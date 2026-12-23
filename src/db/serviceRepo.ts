import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  calculateServiceSettlement,
  canTransitionServiceStatus,
  formatDocumentNumber,
  toLocalDateString,
  validateServiceOrderInput,
  type DpDisposition,
  type PaymentMethod,
  type Rupiah,
  type ServiceOrderInput,
  type ServiceStatus,
} from '@/domain';

import { getProductById } from './productRepo';
import { SYSTEM_SERVICE_PRODUCT_ID } from './schema';

export interface ServiceOrderRecord {
  id: string;
  number: string;
  customerName: string;
  customerWhatsapp: string;
  deviceType: string;
  complaint: string;
  accessories: string;
  estimatedCost: Rupiah;
  dpAmount: Rupiah;
  dpMethod: PaymentMethod | null;
  dpDisposition: DpDisposition;
  status: ServiceStatus;
  transactionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceStatusLog {
  id: string;
  status: ServiceStatus;
  note: string;
  changedAt: string;
}

export interface ServiceOrderDetail extends ServiceOrderRecord {
  logs: ServiceStatusLog[];
}

export interface CreateServiceOrderInput extends ServiceOrderInput {
  dpMethod?: PaymentMethod | null;
}

export interface ServicePickupPartInput {
  productId: string;
  qty: number;
}

export interface CompleteServicePickupInput {
  serviceOrderId: string;
  serviceFee: Rupiah;
  parts: ServicePickupPartInput[];
  paymentMethod: PaymentMethod;
}

interface ServiceOrderRow {
  id: string;
  number: string;
  customer_name: string;
  customer_whatsapp: string;
  device_type: string;
  complaint: string;
  accessories: string;
  estimated_cost: number;
  dp_amount: number;
  dp_method: PaymentMethod | null;
  dp_disposition: DpDisposition;
  status: ServiceStatus;
  transaction_id: string | null;
  created_at: string;
  updated_at: string;
}

interface ServiceStatusLogRow {
  id: string;
  status: ServiceStatus;
  note: string;
  changed_at: string;
}

function mapOrder(row: ServiceOrderRow): ServiceOrderRecord {
  return {
    id: row.id,
    number: row.number,
    customerName: row.customer_name,
    customerWhatsapp: row.customer_whatsapp,
    deviceType: row.device_type,
    complaint: row.complaint,
    accessories: row.accessories,
    estimatedCost: row.estimated_cost,
    dpAmount: row.dp_amount,
    dpMethod: row.dp_method,
    dpDisposition: row.dp_disposition,
    status: row.status,
    transactionId: row.transaction_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createServiceOrder(
  db: SQLiteDatabase,
  input: CreateServiceOrderInput,
): Promise<ServiceOrderDetail> {
  const err = validateServiceOrderInput(input);
  if (err) throw new Error(err);

  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const todayYmd = toLocalDateString(nowDate);
  const id = Crypto.randomUUID();

  await db.withTransactionAsync(async () => {
    const prefix = `SRV-${todayYmd.replaceAll('-', '')}-`;
    const countRow = await db.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM service_orders WHERE number LIKE ?',
      `${prefix}%`,
    );
    const number = formatDocumentNumber('SRV', nowDate, (countRow?.cnt ?? 0) + 1);

    await db.runAsync(
      `INSERT INTO service_orders (
        id, number, customer_name, customer_whatsapp, device_type,
        complaint, accessories, estimated_cost, dp_amount, dp_method,
        dp_disposition, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'none', 'received', ?, ?)`,
      id,
      number,
      input.customerName.trim(),
      input.customerWhatsapp.trim(),
      input.deviceType.trim(),
      input.complaint.trim(),
      input.accessories.trim(),
      input.estimatedCost,
      input.dpAmount,
      input.dpAmount > 0 ? (input.dpMethod ?? 'cash') : null,
      nowIso,
      nowIso,
    );

    await db.runAsync(
      `INSERT INTO service_status_logs (id, service_order_id, status, note, changed_at)
       VALUES (?, ?, 'received', 'Perangkat diterima', ?)`,
      Crypto.randomUUID(),
      id,
      nowIso,
    );
  });

  const detail = await getServiceOrderDetail(db, id);
  if (!detail) throw new Error('Order service gagal dibaca setelah disimpan.');
  return detail;
}

export async function listServiceOrders(db: SQLiteDatabase): Promise<ServiceOrderRecord[]> {
  const rows = await db.getAllAsync<ServiceOrderRow>(
    'SELECT * FROM service_orders ORDER BY created_at DESC LIMIT 100',
  );
  return rows.map(mapOrder);
}

export async function getServiceOrderDetail(
  db: SQLiteDatabase,
  id: string,
): Promise<ServiceOrderDetail | null> {
  const row = await db.getFirstAsync<ServiceOrderRow>(
    'SELECT * FROM service_orders WHERE id = ?',
    id,
  );
  if (!row) return null;

  const logRows = await db.getAllAsync<ServiceStatusLogRow>(
    'SELECT id, status, note, changed_at FROM service_status_logs WHERE service_order_id = ? ORDER BY changed_at ASC',
    id,
  );

  return {
    ...mapOrder(row),
    logs: logRows.map((l) => ({
      id: l.id,
      status: l.status,
      note: l.note,
      changedAt: l.changed_at,
    })),
  };
}

export async function updateServiceStatus(
  db: SQLiteDatabase,
  id: string,
  nextStatus: 'in_progress' | 'ready',
  note = '',
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    const order = await db.getFirstAsync<ServiceOrderRow>(
      'SELECT * FROM service_orders WHERE id = ?',
      id,
    );
    if (!order) throw new Error('Order service tidak ditemukan.');
    if (!canTransitionServiceStatus(order.status, nextStatus)) {
      throw new Error(`Status tidak dapat diubah dari ${order.status} ke ${nextStatus}.`);
    }
    await db.runAsync(
      'UPDATE service_orders SET status = ?, updated_at = ? WHERE id = ?',
      nextStatus,
      nowIso,
      id,
    );
    await db.runAsync(
      'INSERT INTO service_status_logs (id, service_order_id, status, note, changed_at) VALUES (?, ?, ?, ?, ?)',
      Crypto.randomUUID(),
      id,
      nextStatus,
      note.trim() || (nextStatus === 'in_progress' ? 'Mulai dikerjakan' : 'Selesai dikerjakan'),
      nowIso,
    );
  });
}

/** Membatalkan service dan mencatat nasib DP (PRD F8.6). */
export async function cancelServiceOrder(
  db: SQLiteDatabase,
  id: string,
  dpDisposition: 'none' | 'refunded' | 'retained',
  note = '',
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    const order = await db.getFirstAsync<ServiceOrderRow>(
      'SELECT * FROM service_orders WHERE id = ?',
      id,
    );
    if (!order) throw new Error('Order service tidak ditemukan.');
    if (!canTransitionServiceStatus(order.status, 'cancelled')) {
      throw new Error('Order service ini tidak dapat dibatalkan.');
    }
    if (order.dp_amount > 0 && dpDisposition === 'none') {
      throw new Error('Pilih apakah DP dikembalikan atau ditahan sebagai biaya cek.');
    }

    const finalDisposition = order.dp_amount > 0 ? dpDisposition : 'none';
    const logNote =
      note.trim() ||
      (finalDisposition === 'refunded'
        ? 'Dibatalkan (DP dikembalikan)'
        : finalDisposition === 'retained'
          ? 'Dibatalkan (DP ditahan — biaya cek)'
          : 'Dibatalkan');

    await db.runAsync(
      `UPDATE service_orders SET status = 'cancelled', dp_disposition = ?, updated_at = ? WHERE id = ?`,
      finalDisposition,
      nowIso,
      id,
    );
    await db.runAsync(
      `INSERT INTO service_status_logs (id, service_order_id, status, note, changed_at)
       VALUES (?, ?, 'cancelled', ?, ?)`,
      Crypto.randomUUID(),
      id,
      logNote,
      nowIso,
    );
  });
}

/**
 * Menyelesaikan pengambilan service secara atomik (PRD F8.5):
 * biaya jasa + sparepart (mengurangi stok) menjadi transaksi `TRX-...`, dikurangi DP.
 */
export async function completeServicePickup(
  db: SQLiteDatabase,
  input: CompleteServicePickupInput,
): Promise<string> {
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const todayYmd = toLocalDateString(nowDate);
  const trxId = Crypto.randomUUID();

  await db.withTransactionAsync(async () => {
    const order = await db.getFirstAsync<ServiceOrderRow>(
      'SELECT * FROM service_orders WHERE id = ?',
      input.serviceOrderId,
    );
    if (!order) throw new Error('Order service tidak ditemukan.');
    if (!canTransitionServiceStatus(order.status, 'picked_up')) {
      throw new Error('Order harus berstatus Selesai sebelum diambil.');
    }

    let partsTotal = 0;
    const resolvedParts: { id: string; name: string; price: number; qty: number }[] = [];

    for (const part of input.parts) {
      if (part.qty <= 0) continue;
      const product = await getProductById(db, part.productId);
      if (!product || product.type !== 'goods') {
        throw new Error('Sparepart tidak valid.');
      }
      const stock = product.stock ?? 0;
      if (stock < part.qty) {
        throw new Error(`Stok sparepart "${product.name}" tidak cukup (tersisa ${stock}).`);
      }
      partsTotal += product.price * part.qty;
      resolvedParts.push({
        id: product.id,
        name: product.name,
        price: product.price,
        qty: part.qty,
      });
    }

    const settlement = calculateServiceSettlement(input.serviceFee, partsTotal, order.dp_amount);
    const prefix = `TRX-${todayYmd.replaceAll('-', '')}-`;
    const countRow = await db.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM transactions WHERE number LIKE ?',
      `${prefix}%`,
    );
    const trxNumber = formatDocumentNumber('TRX', nowDate, (countRow?.cnt ?? 0) + 1);

    await db.runAsync(
      `INSERT INTO transactions (
        id, number, customer_name, customer_whatsapp,
        subtotal, line_discount, manual_discount, manual_discount_reason,
        total, paid_amount, change_amount, remaining_amount,
        payment_status, status, source_type, created_at
      ) VALUES (?, ?, ?, ?, ?, 0, 0, '', ?, ?, ?, 0, 'paid', 'completed', 'service', ?)`,
      trxId,
      trxNumber,
      order.customer_name,
      order.customer_whatsapp || null,
      settlement.grossTotal,
      settlement.grossTotal,
      settlement.dpApplied + settlement.remainingToPay,
      settlement.refundDue,
      nowIso,
    );

    if (input.serviceFee > 0) {
      await db.runAsync(
        `INSERT INTO transaction_items (
          id, transaction_id, product_id, product_type, product_name,
          unit_price, qty, subtotal, discount, discount_rule_id, total,
          warranty_duration, warranty_unit, warranty_expires_at
        ) VALUES (?, ?, ?, 'service', ?, ?, 1, ?, 0, NULL, ?, 0, 'days', NULL)`,
        Crypto.randomUUID(),
        trxId,
        SYSTEM_SERVICE_PRODUCT_ID,
        `Jasa Service (${order.device_type})`,
        input.serviceFee,
        input.serviceFee,
        input.serviceFee,
      );
    }

    for (const p of resolvedParts) {
      const lineTotal = p.price * p.qty;
      await db.runAsync(
        `INSERT INTO transaction_items (
          id, transaction_id, product_id, product_type, product_name,
          unit_price, qty, subtotal, discount, discount_rule_id, total,
          warranty_duration, warranty_unit, warranty_expires_at
        ) VALUES (?, ?, ?, 'goods', ?, ?, ?, ?, 0, NULL, ?, 0, 'days', NULL)`,
        Crypto.randomUUID(),
        trxId,
        p.id,
        p.name,
        p.price,
        p.qty,
        lineTotal,
        lineTotal,
      );

      await db.runAsync(
        'UPDATE products SET stock = COALESCE(stock, 0) - ?, updated_at = ? WHERE id = ?',
        p.qty,
        nowIso,
        p.id,
      );
      await db.runAsync(
        `INSERT INTO stock_movements (id, product_id, quantity_delta, reason, note, occurred_at)
         VALUES (?, ?, ?, 'sale', ?, ?)`,
        Crypto.randomUUID(),
        p.id,
        -p.qty,
        `${trxNumber} (${order.number})`,
        nowIso,
      );
    }

    if (settlement.dpApplied > 0) {
      await db.runAsync(
        'INSERT INTO payments (id, transaction_id, method, amount, paid_at) VALUES (?, ?, ?, ?, ?)',
        Crypto.randomUUID(),
        trxId,
        order.dp_method ?? 'cash',
        settlement.dpApplied,
        order.created_at,
      );
    }
    if (settlement.remainingToPay > 0) {
      await db.runAsync(
        'INSERT INTO payments (id, transaction_id, method, amount, paid_at) VALUES (?, ?, ?, ?, ?)',
        Crypto.randomUUID(),
        trxId,
        input.paymentMethod,
        settlement.remainingToPay,
        nowIso,
      );
    }

    await db.runAsync(
      `UPDATE service_orders
       SET status = 'picked_up', dp_disposition = ?, transaction_id = ?, updated_at = ?
       WHERE id = ?`,
      order.dp_amount > 0 ? 'applied' : 'none',
      trxId,
      nowIso,
      order.id,
    );
    await db.runAsync(
      `INSERT INTO service_status_logs (id, service_order_id, status, note, changed_at)
       VALUES (?, ?, 'picked_up', ?, ?)`,
      Crypto.randomUUID(),
      order.id,
      `Diambil · ${trxNumber}`,
      nowIso,
    );
  });

  return trxId;
}
