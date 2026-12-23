import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  calculateCart,
  calculateSubscriptionExpiry,
  calculateWarrantyExpiry,
  formatDocumentNumber,
  summarizePayments,
  toLocalDateString,
  type Payment,
  type PaymentMethod,
  type Product,
  type ProductType,
  type Rupiah,
  type WarrantyUnit,
} from '@/domain';

import { listActiveDiscountRules } from './discountRepo';
import { getProductById } from './productRepo';

export interface CheckoutItemInput {
  productId: string;
  qty: number;
  serialNumbers?: string[];
}

export interface CreateTransactionInput {
  items: CheckoutItemInput[];
  payments: Payment[];
  manualDiscount?: Rupiah;
  manualDiscountReason?: string;
  customerName?: string;
  customerWhatsapp?: string;
  allowPartial?: boolean;
}

export interface TransactionRecord {
  id: string;
  number: string;
  customerName: string | null;
  customerWhatsapp: string | null;
  subtotal: Rupiah;
  lineDiscount: Rupiah;
  manualDiscount: Rupiah;
  manualDiscountReason: string;
  total: Rupiah;
  paidAmount: Rupiah;
  changeAmount: Rupiah;
  remainingAmount: Rupiah;
  paymentStatus: 'paid' | 'partial';
  status: 'completed' | 'voided';
  voidReason: string | null;
  voidedAt: string | null;
  createdAt: string;
}

export interface TransactionItemRecord {
  id: string;
  transactionId: string;
  productId: string;
  productType: ProductType;
  productName: string;
  unitPrice: Rupiah;
  qty: number;
  subtotal: Rupiah;
  discount: Rupiah;
  discountRuleId: string | null;
  total: Rupiah;
  warrantyDuration: number;
  warrantyUnit: WarrantyUnit;
  warrantyExpiresAt: string | null;
  serialNumbers: string[];
}

export interface TransactionDetail extends TransactionRecord {
  items: TransactionItemRecord[];
  payments: (Payment & { id: string; paidAt: string })[];
}

export interface SerialSearchResult {
  id: string;
  serialNumber: string;
  productName: string;
  warrantyExpiresAt: string | null;
  transactionId: string;
  transactionNumber: string;
  customerName: string | null;
  transactionStatus: 'completed' | 'voided';
  createdAt: string;
}

interface TransactionRow {
  id: string;
  number: string;
  customer_name: string | null;
  customer_whatsapp: string | null;
  subtotal: number;
  line_discount: number;
  manual_discount: number;
  manual_discount_reason: string;
  total: number;
  paid_amount: number;
  change_amount: number;
  remaining_amount: number;
  payment_status: 'paid' | 'partial';
  status: 'completed' | 'voided';
  void_reason: string | null;
  voided_at: string | null;
  created_at: string;
}

interface TransactionItemRow {
  id: string;
  transaction_id: string;
  product_id: string;
  product_type: ProductType;
  product_name: string;
  unit_price: number;
  qty: number;
  subtotal: number;
  discount: number;
  discount_rule_id: string | null;
  total: number;
  warranty_duration: number;
  warranty_unit: WarrantyUnit;
  warranty_expires_at: string | null;
}

interface PaymentRow {
  id: string;
  method: PaymentMethod;
  amount: number;
  paid_at: string;
}

interface SerialRow {
  transaction_item_id: string;
  serial_number: string;
}

function mapTransaction(row: TransactionRow): TransactionRecord {
  return {
    id: row.id,
    number: row.number,
    customerName: row.customer_name,
    customerWhatsapp: row.customer_whatsapp,
    subtotal: row.subtotal,
    lineDiscount: row.line_discount,
    manualDiscount: row.manual_discount,
    manualDiscountReason: row.manual_discount_reason,
    total: row.total,
    paidAmount: row.paid_amount,
    changeAmount: row.change_amount,
    remainingAmount: row.remaining_amount,
    paymentStatus: row.payment_status,
    status: row.status,
    voidReason: row.void_reason,
    voidedAt: row.voided_at,
    createdAt: row.created_at,
  };
}

/**
 * Menyimpan transaksi secara atomik (PRD F3, F4, F6, bagian 7):
 * - Memeriksa stok & nomor seri wajib di dalam transaksi.
 * - Menyalin (snapshot) nama, harga, diskon, dan garansi produk.
 * - Mengurangi stok barang dan mencatat stock_movements.
 */
export async function createTransaction(
  db: SQLiteDatabase,
  input: CreateTransactionInput,
): Promise<TransactionDetail> {
  if (input.items.length === 0) {
    throw new Error('Keranjang masih kosong.');
  }
  if (!input.allowPartial && input.payments.length === 0) {
    throw new Error('Masukkan minimal satu pembayaran.');
  }

  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const todayYmd = toLocalDateString(nowDate);
  const trxId = Crypto.randomUUID();

  await db.withTransactionAsync(async () => {
    const productMap = new Map<string, Product>();
    const serialMap = new Map<string, string[]>();

    for (const item of input.items) {
      const product = await getProductById(db, item.productId);
      if (!product || !product.isActive) {
        throw new Error('Ada produk yang tidak ditemukan atau sudah diarsipkan.');
      }
      if (product.type === 'goods') {
        const currentStock = product.stock ?? 0;
        if (currentStock < item.qty) {
          throw new Error(`Stok "${product.name}" tidak cukup (tersisa ${currentStock}).`);
        }
      }
      const serials = (item.serialNumbers ?? []).map((s) => s.trim()).filter(Boolean);
      if (product.type === 'goods' && product.requiresSerial && serials.length < item.qty) {
        throw new Error(
          `Nomor seri wajib diisi untuk setiap unit "${product.name}" (${item.qty} unit).`,
        );
      }
      productMap.set(product.id, product);
      serialMap.set(product.id, serials);
    }

    const rules = await listActiveDiscountRules(db);
    const cartSummary = calculateCart(
      input.items.map((item) => {
        const p = productMap.get(item.productId)!;
        return { productId: p.id, name: p.name, unitPrice: p.price, qty: item.qty };
      }),
      rules,
      todayYmd,
      input.manualDiscount ?? 0,
    );

    const paymentSummary = summarizePayments(cartSummary.total, input.payments);
    if (!input.allowPartial && !paymentSummary.isPaidOff) {
      throw new Error('Pembayaran belum mencukupi total tagihan.');
    }

    const prefix = `TRX-${todayYmd.replaceAll('-', '')}-`;
    const countRow = await db.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM transactions WHERE number LIKE ?',
      `${prefix}%`,
    );
    const seq = (countRow?.cnt ?? 0) + 1;
    const trxNumber = formatDocumentNumber('TRX', nowDate, seq);

    await db.runAsync(
      `INSERT INTO transactions (
        id, number, customer_name, customer_whatsapp,
        subtotal, line_discount, manual_discount, manual_discount_reason,
        total, paid_amount, change_amount, remaining_amount,
        payment_status, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?)`,
      trxId,
      trxNumber,
      input.customerName?.trim() || null,
      input.customerWhatsapp?.trim() || null,
      cartSummary.subtotal,
      cartSummary.lineDiscount,
      cartSummary.manualDiscount,
      (input.manualDiscountReason ?? '').trim(),
      cartSummary.total,
      paymentSummary.paid,
      paymentSummary.change,
      paymentSummary.remaining,
      paymentSummary.isPaidOff ? 'paid' : 'partial',
      nowIso,
    );

    for (const line of cartSummary.lines) {
      const product = productMap.get(line.productId)!;
      const itemId = Crypto.randomUUID();
      const warrantyExpiresAt =
        product.type === 'goods'
          ? calculateWarrantyExpiry(todayYmd, product.warrantyDuration, product.warrantyUnit)
          : null;

      await db.runAsync(
        `INSERT INTO transaction_items (
          id, transaction_id, product_id, product_type, product_name,
          unit_price, qty, subtotal, discount, discount_rule_id, total,
          warranty_duration, warranty_unit, warranty_expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        itemId,
        trxId,
        product.id,
        product.type,
        product.name,
        line.unitPrice,
        line.qty,
        line.subtotal,
        line.discount,
        line.discountRuleId,
        line.total,
        product.warrantyDuration,
        product.warrantyUnit,
        warrantyExpiresAt,
      );

      const serials = serialMap.get(product.id) ?? [];
      for (const sn of serials) {
        await db.runAsync(
          `INSERT INTO serial_units (
            id, transaction_item_id, transaction_id, product_id, product_name,
            serial_number, warranty_expires_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          Crypto.randomUUID(),
          itemId,
          trxId,
          product.id,
          product.name,
          sn,
          warrantyExpiresAt,
          nowIso,
        );
      }

      if (product.type === 'goods') {
        await db.runAsync(
          'UPDATE products SET stock = COALESCE(stock, 0) - ?, updated_at = ? WHERE id = ?',
          line.qty,
          nowIso,
          product.id,
        );
        await db.runAsync(
          `INSERT INTO stock_movements (id, product_id, quantity_delta, reason, note, occurred_at)
           VALUES (?, ?, ?, 'sale', ?, ?)`,
          Crypto.randomUUID(),
          product.id,
          -line.qty,
          trxNumber,
          nowIso,
        );
      }

      // Alokasi kunci lisensi otomatis saat lunas (PRD F7.3)
      if (product.type === 'software' && paymentSummary.isPaidOff) {
        const defaultPlan = await db.getFirstAsync<{
          id: string;
          billing_type: string;
          duration_months: number | null;
        }>(
          'SELECT id, billing_type, duration_months FROM license_plans WHERE product_id = ? AND is_active = 1 ORDER BY created_at ASC LIMIT 1',
          product.id,
        );
        const expiresAt =
          defaultPlan?.billing_type === 'subscription' && defaultPlan.duration_months
            ? calculateSubscriptionExpiry(todayYmd, defaultPlan.duration_months)
            : product.supportDurationMonths
              ? calculateSubscriptionExpiry(todayYmd, product.supportDurationMonths)
              : null;

        for (let u = 0; u < line.qty; u += 1) {
          const available = await db.getFirstAsync<{ id: string }>(
            "SELECT id FROM license_keys WHERE product_id = ? AND status = 'available' ORDER BY created_at ASC LIMIT 1",
            product.id,
          );
          if (available) {
            await db.runAsync(
              `UPDATE license_keys
               SET status = 'assigned', plan_id = ?, transaction_id = ?,
                   customer_name = ?, customer_whatsapp = ?,
                   starts_at = ?, expires_at = ?, updated_at = ?
               WHERE id = ?`,
              defaultPlan?.id ?? null,
              trxId,
              input.customerName?.trim() || null,
              input.customerWhatsapp?.trim() || null,
              todayYmd,
              expiresAt,
              nowIso,
              available.id,
            );
          } else {
            await db.runAsync(
              `INSERT INTO license_keys (
                id, product_id, plan_id, license_key, status, transaction_id,
                customer_name, customer_whatsapp, starts_at, expires_at, created_at, updated_at
              ) VALUES (?, ?, ?, NULL, 'pending_key', ?, ?, ?, ?, ?, ?, ?)`,
              Crypto.randomUUID(),
              product.id,
              defaultPlan?.id ?? null,
              trxId,
              input.customerName?.trim() || null,
              input.customerWhatsapp?.trim() || null,
              todayYmd,
              expiresAt,
              nowIso,
              nowIso,
            );
          }
        }
      }
    }

    for (const payment of input.payments) {
      await db.runAsync(
        `INSERT INTO payments (id, transaction_id, method, amount, paid_at)
         VALUES (?, ?, ?, ?, ?)`,
        Crypto.randomUUID(),
        trxId,
        payment.method,
        payment.amount,
        nowIso,
      );
    }
  });

  const detail = await getTransactionDetail(db, trxId);
  if (!detail) throw new Error('Transaksi gagal dibaca setelah disimpan.');
  return detail;
}

export async function getTransactionDetail(
  db: SQLiteDatabase,
  id: string,
): Promise<TransactionDetail | null> {
  const trxRow = await db.getFirstAsync<TransactionRow>(
    'SELECT * FROM transactions WHERE id = ?',
    id,
  );
  if (!trxRow) return null;

  const [itemRows, serialRows, paymentRows] = await Promise.all([
    db.getAllAsync<TransactionItemRow>(
      'SELECT * FROM transaction_items WHERE transaction_id = ?',
      id,
    ),
    db.getAllAsync<SerialRow>(
      'SELECT transaction_item_id, serial_number FROM serial_units WHERE transaction_id = ?',
      id,
    ),
    db.getAllAsync<PaymentRow>(
      'SELECT id, method, amount, paid_at FROM payments WHERE transaction_id = ? ORDER BY paid_at ASC',
      id,
    ),
  ]);

  const serialsByItem = new Map<string, string[]>();
  for (const s of serialRows) {
    const arr = serialsByItem.get(s.transaction_item_id) ?? [];
    arr.push(s.serial_number);
    serialsByItem.set(s.transaction_item_id, arr);
  }

  return {
    ...mapTransaction(trxRow),
    items: itemRows.map((r) => ({
      id: r.id,
      transactionId: r.transaction_id,
      productId: r.product_id,
      productType: r.product_type,
      productName: r.product_name,
      unitPrice: r.unit_price,
      qty: r.qty,
      subtotal: r.subtotal,
      discount: r.discount,
      discountRuleId: r.discount_rule_id,
      total: r.total,
      warrantyDuration: r.warranty_duration,
      warrantyUnit: r.warranty_unit,
      warrantyExpiresAt: r.warranty_expires_at,
      serialNumbers: serialsByItem.get(r.id) ?? [],
    })),
    payments: paymentRows.map((p) => ({
      id: p.id,
      method: p.method,
      amount: p.amount,
      paidAt: p.paid_at,
    })),
  };
}

export async function listTransactions(
  db: SQLiteDatabase,
  limit = 100,
): Promise<TransactionRecord[]> {
  const rows = await db.getAllAsync<TransactionRow>(
    'SELECT * FROM transactions ORDER BY created_at DESC LIMIT ?',
    limit,
  );
  return rows.map(mapTransaction);
}

/**
 * Membatalkan transaksi secara atomik (PRD F3.5):
 * status menjadi `voided`, stok barang dikembalikan, tidak menghapus catatan.
 */
export async function voidTransaction(
  db: SQLiteDatabase,
  transactionId: string,
  reason: string,
): Promise<void> {
  const trimmed = reason.trim();
  if (!trimmed) {
    throw new Error('Alasan pembatalan wajib diisi.');
  }

  const nowIso = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    const trx = await db.getFirstAsync<TransactionRow>(
      'SELECT * FROM transactions WHERE id = ?',
      transactionId,
    );
    if (!trx) throw new Error('Transaksi tidak ditemukan.');
    if (trx.status === 'voided') throw new Error('Transaksi sudah dibatalkan sebelumnya.');

    await db.runAsync(
      `UPDATE transactions SET status = 'voided', void_reason = ?, voided_at = ? WHERE id = ?`,
      trimmed,
      nowIso,
      transactionId,
    );

    const items = await db.getAllAsync<TransactionItemRow>(
      'SELECT * FROM transaction_items WHERE transaction_id = ?',
      transactionId,
    );
    for (const item of items) {
      if (item.product_type === 'goods') {
        await db.runAsync(
          'UPDATE products SET stock = COALESCE(stock, 0) + ?, updated_at = ? WHERE id = ?',
          item.qty,
          nowIso,
          item.product_id,
        );
        await db.runAsync(
          `INSERT INTO stock_movements (id, product_id, quantity_delta, reason, note, occurred_at)
           VALUES (?, ?, ?, 'void_restore', ?, ?)`,
          Crypto.randomUUID(),
          item.product_id,
          item.qty,
          `Batal ${trx.number}`,
          nowIso,
        );
      }
    }

    // Aturan void kunci lisensi (PRD F7.8):
    // belum dikirim → kembali ke stok; sudah dikirim → dicabut (revoked).
    const linkedKeys = await db.getAllAsync<{
      id: string;
      status: string;
      sent_at: string | null;
    }>('SELECT id, status, sent_at FROM license_keys WHERE transaction_id = ?', transactionId);

    for (const key of linkedKeys) {
      if (key.status === 'assigned' && key.sent_at === null) {
        await db.runAsync(
          `UPDATE license_keys
           SET status = 'available', plan_id = NULL, transaction_id = NULL,
               customer_name = NULL, customer_whatsapp = NULL,
               starts_at = NULL, expires_at = NULL, updated_at = ?
           WHERE id = ?`,
          nowIso,
          key.id,
        );
      } else {
        await db.runAsync(
          "UPDATE license_keys SET status = 'revoked', updated_at = ? WHERE id = ?",
          nowIso,
          key.id,
        );
      }
    }
  });
}

export async function searchSerialUnits(
  db: SQLiteDatabase,
  query: string,
): Promise<SerialSearchResult[]> {
  const needle = query.trim();
  if (!needle) return [];
  const rows = await db.getAllAsync<{
    id: string;
    serial_number: string;
    product_name: string;
    warranty_expires_at: string | null;
    transaction_id: string;
    transaction_number: string;
    customer_name: string | null;
    transaction_status: 'completed' | 'voided';
    created_at: string;
  }>(
    `SELECT s.id, s.serial_number, s.product_name, s.warranty_expires_at,
            s.transaction_id, t.number AS transaction_number,
            t.customer_name, t.status AS transaction_status, s.created_at
     FROM serial_units s
     JOIN transactions t ON t.id = s.transaction_id
     WHERE s.serial_number LIKE ?
     ORDER BY s.created_at DESC
     LIMIT 50`,
    `%${needle}%`,
  );

  return rows.map((r) => ({
    id: r.id,
    serialNumber: r.serial_number,
    productName: r.product_name,
    warrantyExpiresAt: r.warranty_expires_at,
    transactionId: r.transaction_id,
    transactionNumber: r.transaction_number,
    customerName: r.customer_name,
    transactionStatus: r.transaction_status,
    createdAt: r.created_at,
  }));
}

/**
 * Melunasi tagihan yang sebelumnya disimpan sebagai Belum Lunas (untuk transaksi remote).
 * Juga otomatis mengalokasikan kunci lisensi software jika ada (PRD F7.3).
 */
export async function settleTransaction(
  db: SQLiteDatabase,
  transactionId: string,
  method: PaymentMethod,
  amountPaid: Rupiah,
): Promise<void> {
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const todayYmd = toLocalDateString(nowDate);

  await db.withTransactionAsync(async () => {
    const trx = await db.getFirstAsync<TransactionRow>(
      'SELECT * FROM transactions WHERE id = ?',
      transactionId,
    );
    if (!trx) throw new Error('Transaksi tidak ditemukan.');
    if (trx.status === 'voided') throw new Error('Transaksi sudah dibatalkan.');
    if (trx.payment_status === 'paid') throw new Error('Transaksi ini sudah lunas.');

    const existingPayments = await db.getAllAsync<PaymentRow>(
      'SELECT id, method, amount, paid_at FROM payments WHERE transaction_id = ?',
      transactionId,
    );
    const allPayments: Payment[] = [
      ...existingPayments.map((p) => ({ method: p.method, amount: p.amount })),
      { method, amount: amountPaid },
    ];
    const summary = summarizePayments(trx.total, allPayments);

    await db.runAsync(
      'INSERT INTO payments (id, transaction_id, method, amount, paid_at) VALUES (?, ?, ?, ?, ?)',
      Crypto.randomUUID(),
      transactionId,
      method,
      amountPaid,
      nowIso,
    );

    await db.runAsync(
      `UPDATE transactions
       SET paid_amount = ?, change_amount = ?, remaining_amount = ?, payment_status = ?
       WHERE id = ?`,
      summary.paid,
      summary.change,
      summary.remaining,
      summary.isPaidOff ? 'paid' : 'partial',
      transactionId,
    );

    if (summary.isPaidOff) {
      const swItems = await db.getAllAsync<TransactionItemRow>(
        "SELECT * FROM transaction_items WHERE transaction_id = ? AND product_type = 'software'",
        transactionId,
      );
      for (const item of swItems) {
        const product = await getProductById(db, item.product_id);
        const defaultPlan = await db.getFirstAsync<{
          id: string;
          billing_type: string;
          duration_months: number | null;
        }>(
          'SELECT id, billing_type, duration_months FROM license_plans WHERE product_id = ? AND is_active = 1 ORDER BY created_at ASC LIMIT 1',
          item.product_id,
        );
        const expiresAt =
          defaultPlan?.billing_type === 'subscription' && defaultPlan.duration_months
            ? calculateSubscriptionExpiry(todayYmd, defaultPlan.duration_months)
            : product?.supportDurationMonths
              ? calculateSubscriptionExpiry(todayYmd, product.supportDurationMonths)
              : null;

        for (let u = 0; u < item.qty; u += 1) {
          const available = await db.getFirstAsync<{ id: string }>(
            "SELECT id FROM license_keys WHERE product_id = ? AND status = 'available' ORDER BY created_at ASC LIMIT 1",
            item.product_id,
          );
          if (available) {
            await db.runAsync(
              `UPDATE license_keys
               SET status = 'assigned', plan_id = ?, transaction_id = ?,
                   customer_name = ?, customer_whatsapp = ?,
                   starts_at = ?, expires_at = ?, updated_at = ?
               WHERE id = ?`,
              defaultPlan?.id ?? null,
              transactionId,
              trx.customer_name,
              trx.customer_whatsapp,
              todayYmd,
              expiresAt,
              nowIso,
              available.id,
            );
          } else {
            await db.runAsync(
              `INSERT INTO license_keys (
                id, product_id, plan_id, license_key, status, transaction_id,
                customer_name, customer_whatsapp, starts_at, expires_at, created_at, updated_at
              ) VALUES (?, ?, ?, NULL, 'pending_key', ?, ?, ?, ?, ?, ?, ?)`,
              Crypto.randomUUID(),
              item.product_id,
              defaultPlan?.id ?? null,
              transactionId,
              trx.customer_name,
              trx.customer_whatsapp,
              todayYmd,
              expiresAt,
              nowIso,
              nowIso,
            );
          }
        }
      }
    }
  });
}
