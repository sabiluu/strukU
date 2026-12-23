import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  extendSubscriptionExpiry,
  formatDocumentNumber,
  parseLicenseKeyBatch,
  toLocalDateString,
  validateLicensePlanInput,
  type LicenseBillingType,
  type LicenseKeyStatus,
  type LicensePlanInput,
  type PaymentMethod,
  type Rupiah,
} from '@/domain';

export interface LicensePlan {
  id: string;
  productId: string;
  productName: string;
  name: string;
  billingType: LicenseBillingType;
  durationMonths: number | null;
  price: Rupiah;
  isActive: boolean;
}

export interface LicenseKeyRecord {
  id: string;
  productId: string;
  productName: string;
  planId: string | null;
  planName: string | null;
  licenseKey: string | null;
  status: LicenseKeyStatus;
  transactionId: string | null;
  transactionNumber: string | null;
  customerName: string | null;
  customerWhatsapp: string | null;
  startsAt: string | null;
  expiresAt: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface ImportKeysResult {
  inserted: number;
  duplicates: number;
}

interface PlanRow {
  id: string;
  product_id: string;
  product_name: string;
  name: string;
  billing_type: LicenseBillingType;
  duration_months: number | null;
  price: number;
  is_active: number;
}

interface LicenseKeyRow {
  id: string;
  product_id: string;
  product_name: string;
  plan_id: string | null;
  plan_name: string | null;
  license_key: string | null;
  status: LicenseKeyStatus;
  transaction_id: string | null;
  transaction_number: string | null;
  customer_name: string | null;
  customer_whatsapp: string | null;
  starts_at: string | null;
  expires_at: string | null;
  sent_at: string | null;
  created_at: string;
}

function mapPlan(row: PlanRow): LicensePlan {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    name: row.name,
    billingType: row.billing_type,
    durationMonths: row.duration_months,
    price: row.price,
    isActive: row.is_active === 1,
  };
}

function mapKey(row: LicenseKeyRow): LicenseKeyRecord {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    planId: row.plan_id,
    planName: row.plan_name,
    licenseKey: row.license_key,
    status: row.status,
    transactionId: row.transaction_id,
    transactionNumber: row.transaction_number,
    customerName: row.customer_name,
    customerWhatsapp: row.customer_whatsapp,
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    sentAt: row.sent_at,
    createdAt: row.created_at,
  };
}

export async function listLicensePlans(
  db: SQLiteDatabase,
  productId?: string,
): Promise<LicensePlan[]> {
  const where = productId
    ? 'WHERE lp.is_active = 1 AND lp.product_id = ?'
    : 'WHERE lp.is_active = 1';
  const rows = productId
    ? await db.getAllAsync<PlanRow>(
        `SELECT lp.*, p.name AS product_name
         FROM license_plans lp
         JOIN products p ON p.id = lp.product_id
         ${where}
         ORDER BY p.name COLLATE NOCASE ASC, lp.price ASC`,
        productId,
      )
    : await db.getAllAsync<PlanRow>(
        `SELECT lp.*, p.name AS product_name
         FROM license_plans lp
         JOIN products p ON p.id = lp.product_id
         ${where}
         ORDER BY p.name COLLATE NOCASE ASC, lp.price ASC`,
      );
  return rows.map(mapPlan);
}

export async function createLicensePlan(
  db: SQLiteDatabase,
  input: LicensePlanInput,
): Promise<void> {
  const err = validateLicensePlanInput(input);
  if (err) throw new Error(err);

  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO license_plans (
      id, product_id, name, billing_type, duration_months, price, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    Crypto.randomUUID(),
    input.productId,
    input.name.trim(),
    input.billingType,
    input.billingType === 'subscription' ? input.durationMonths : null,
    input.price,
    now,
    now,
  );
}

export async function deleteLicensePlan(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync(
    'UPDATE license_plans SET is_active = 0, updated_at = ? WHERE id = ?',
    new Date().toISOString(),
    id,
  );
}

/** Mengimpor daftar kunci lisensi (PRD F7.2); duplikat ditolak tanpa menggagalkan yang unik. */
export async function importLicenseKeys(
  db: SQLiteDatabase,
  productId: string,
  rawText: string,
): Promise<ImportKeysResult> {
  const { keys, duplicateInBatch } = parseLicenseKeyBatch(rawText);
  if (keys.length === 0) {
    throw new Error('Masukkan minimal satu kunci lisensi.');
  }

  let inserted = 0;
  let existingDupes = 0;
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    for (const key of keys) {
      const exists = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM license_keys WHERE UPPER(license_key) = UPPER(?)',
        key,
      );
      if (exists) {
        existingDupes += 1;
        continue;
      }
      await db.runAsync(
        `INSERT INTO license_keys (
          id, product_id, license_key, status, created_at, updated_at
        ) VALUES (?, ?, ?, 'available', ?, ?)`,
        Crypto.randomUUID(),
        productId,
        key,
        now,
        now,
      );
      inserted += 1;
    }
  });

  return {
    inserted,
    duplicates: duplicateInBatch.length + existingDupes,
  };
}

export async function listLicenseKeys(
  db: SQLiteDatabase,
  status?: LicenseKeyStatus,
): Promise<LicenseKeyRecord[]> {
  const baseQuery = `
    SELECT lk.*, p.name AS product_name, lp.name AS plan_name, t.number AS transaction_number
    FROM license_keys lk
    JOIN products p ON p.id = lk.product_id
    LEFT JOIN license_plans lp ON lp.id = lk.plan_id
    LEFT JOIN transactions t ON t.id = lk.transaction_id
  `;
  const rows = status
    ? await db.getAllAsync<LicenseKeyRow>(
        `${baseQuery} WHERE lk.status = ? ORDER BY lk.updated_at DESC`,
        status,
      )
    : await db.getAllAsync<LicenseKeyRow>(`${baseQuery} ORDER BY lk.updated_at DESC`);
  return rows.map(mapKey);
}

export async function listLicensesByTransaction(
  db: SQLiteDatabase,
  transactionId: string,
): Promise<LicenseKeyRecord[]> {
  const rows = await db.getAllAsync<LicenseKeyRow>(
    `SELECT lk.*, p.name AS product_name, lp.name AS plan_name, t.number AS transaction_number
     FROM license_keys lk
     JOIN products p ON p.id = lk.product_id
     LEFT JOIN license_plans lp ON lp.id = lk.plan_id
     LEFT JOIN transactions t ON t.id = lk.transaction_id
     WHERE lk.transaction_id = ?
     ORDER BY lk.created_at ASC`,
    transactionId,
  );
  return rows.map(mapKey);
}

export async function markLicenseSent(db: SQLiteDatabase, licenseKeyId: string): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    'UPDATE license_keys SET sent_at = COALESCE(sent_at, ?), updated_at = ? WHERE id = ?',
    now,
    now,
    licenseKeyId,
  );
}

/** Memenuhi baris `pending_key` memakai stok kunci `available` pertama untuk produk tersebut. */
export async function fulfillPendingLicense(
  db: SQLiteDatabase,
  pendingId: string,
): Promise<boolean> {
  let fulfilled = false;
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const pending = await db.getFirstAsync<{
      id: string;
      product_id: string;
      plan_id: string | null;
      transaction_id: string | null;
      customer_name: string | null;
      customer_whatsapp: string | null;
      starts_at: string | null;
      expires_at: string | null;
    }>("SELECT * FROM license_keys WHERE id = ? AND status = 'pending_key'", pendingId);
    if (!pending) return;

    const available = await db.getFirstAsync<{ id: string }>(
      "SELECT id FROM license_keys WHERE product_id = ? AND status = 'available' ORDER BY created_at ASC LIMIT 1",
      pending.product_id,
    );
    if (!available) return;

    await db.runAsync(
      `UPDATE license_keys
       SET status = 'assigned', plan_id = ?, transaction_id = ?,
           customer_name = ?, customer_whatsapp = ?,
           starts_at = ?, expires_at = ?, updated_at = ?
       WHERE id = ?`,
      pending.plan_id,
      pending.transaction_id,
      pending.customer_name,
      pending.customer_whatsapp,
      pending.starts_at,
      pending.expires_at,
      now,
      available.id,
    );
    await db.runAsync('DELETE FROM license_keys WHERE id = ?', pending.id);
    fulfilled = true;
  });

  return fulfilled;
}

/**
 * Perpanjangan langganan (PRD F7.7):
 * membuat transaksi baru dan memperpanjang `expires_at` pada kunci lisensi yang sama.
 */
export async function renewLicense(
  db: SQLiteDatabase,
  licenseId: string,
  durationMonths: number,
  price: Rupiah,
  method: PaymentMethod,
): Promise<string> {
  if (durationMonths < 1) throw new Error('Durasi perpanjangan minimal 1 bulan.');
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const todayYmd = toLocalDateString(nowDate);
  const trxId = Crypto.randomUUID();

  await db.withTransactionAsync(async () => {
    const lic = await db.getFirstAsync<LicenseKeyRow>(
      `SELECT lk.*, p.name AS product_name, lp.name AS plan_name, t.number AS transaction_number
       FROM license_keys lk
       JOIN products p ON p.id = lk.product_id
       LEFT JOIN license_plans lp ON lp.id = lk.plan_id
       LEFT JOIN transactions t ON t.id = lk.transaction_id
       WHERE lk.id = ? AND lk.status = 'assigned'`,
      licenseId,
    );
    if (!lic) throw new Error('Lisensi aktif tidak ditemukan.');

    const prefix = `TRX-${todayYmd.replaceAll('-', '')}-`;
    const countRow = await db.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM transactions WHERE number LIKE ?',
      `${prefix}%`,
    );
    const trxNumber = formatDocumentNumber('TRX', nowDate, (countRow?.cnt ?? 0) + 1);
    const nextExpires = extendSubscriptionExpiry(lic.expires_at, todayYmd, durationMonths);

    await db.runAsync(
      `INSERT INTO transactions (
        id, number, customer_name, customer_whatsapp,
        subtotal, line_discount, manual_discount, manual_discount_reason,
        total, paid_amount, change_amount, remaining_amount,
        payment_status, status, created_at
      ) VALUES (?, ?, ?, ?, ?, 0, 0, '', ?, ?, 0, 0, 'paid', 'completed', ?)`,
      trxId,
      trxNumber,
      lic.customer_name,
      lic.customer_whatsapp,
      price,
      price,
      price,
      nowIso,
    );

    await db.runAsync(
      `INSERT INTO transaction_items (
        id, transaction_id, product_id, product_type, product_name,
        unit_price, qty, subtotal, discount, discount_rule_id, total,
        warranty_duration, warranty_unit, warranty_expires_at
      ) VALUES (?, ?, ?, 'software', ?, ?, 1, ?, 0, NULL, ?, 0, 'months', NULL)`,
      Crypto.randomUUID(),
      trxId,
      lic.product_id,
      `Perpanjangan ${lic.product_name} (${durationMonths} bln)`,
      price,
      price,
      price,
    );

    await db.runAsync(
      'INSERT INTO payments (id, transaction_id, method, amount, paid_at) VALUES (?, ?, ?, ?, ?)',
      Crypto.randomUUID(),
      trxId,
      method,
      price,
      nowIso,
    );

    await db.runAsync(
      'UPDATE license_keys SET expires_at = ?, updated_at = ? WHERE id = ?',
      nextExpires,
      nowIso,
      licenseId,
    );
  });

  return trxId;
}
