import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { validateRule, type DiscountRule, type DiscountType, type Rupiah } from '@/domain';

import { getProductById } from './productRepo';

export interface DiscountRuleWithProduct extends DiscountRule {
  productName: string;
  productPrice: Rupiah;
}

export interface DiscountRuleInput {
  productId: string;
  minQty: number;
  type: DiscountType;
  value: number;
  startDate?: string | null;
  endDate?: string | null;
  active: boolean;
}

interface DiscountRuleRow {
  id: string;
  product_id: string;
  min_qty: number;
  type: DiscountType;
  value: number;
  start_date: string | null;
  end_date: string | null;
  is_active: number;
}

interface DiscountRuleJoinedRow extends DiscountRuleRow {
  product_name: string;
  product_price: number;
}

function mapRule(row: DiscountRuleRow): DiscountRule {
  return {
    id: row.id,
    productId: row.product_id,
    minQty: row.min_qty,
    type: row.type,
    value: row.value,
    startDate: row.start_date,
    endDate: row.end_date,
    active: row.is_active === 1,
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeDate(raw?: string | null): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;
  if (!DATE_RE.test(trimmed)) {
    throw new Error('Format tanggal harus YYYY-MM-DD (contoh: 2026-12-31).');
  }
  return trimmed;
}

export async function listActiveDiscountRules(db: SQLiteDatabase): Promise<DiscountRule[]> {
  const rows = await db.getAllAsync<DiscountRuleRow>(
    'SELECT * FROM discount_rules WHERE is_active = 1 ORDER BY min_qty ASC',
  );
  return rows.map(mapRule);
}

export async function listDiscountRules(db: SQLiteDatabase): Promise<DiscountRuleWithProduct[]> {
  const rows = await db.getAllAsync<DiscountRuleJoinedRow>(
    `SELECT d.*, p.name AS product_name, p.price AS product_price
     FROM discount_rules d
     JOIN products p ON p.id = d.product_id
     ORDER BY p.name COLLATE NOCASE ASC, d.min_qty ASC`,
  );
  return rows.map((r) => ({
    ...mapRule(r),
    productName: r.product_name,
    productPrice: r.product_price,
  }));
}

export async function getDiscountRuleById(
  db: SQLiteDatabase,
  id: string,
): Promise<DiscountRule | null> {
  const row = await db.getFirstAsync<DiscountRuleRow>(
    'SELECT * FROM discount_rules WHERE id = ?',
    id,
  );
  return row ? mapRule(row) : null;
}

export async function createDiscountRule(
  db: SQLiteDatabase,
  input: DiscountRuleInput,
): Promise<DiscountRule> {
  const product = await getProductById(db, input.productId);
  if (!product) throw new Error('Produk tidak ditemukan.');

  const startDate = normalizeDate(input.startDate);
  const endDate = normalizeDate(input.endDate);
  const errors = validateRule(
    { minQty: input.minQty, type: input.type, value: input.value, startDate, endDate },
    product.price,
  );
  if (errors.length > 0) throw new Error(errors[0].message);

  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO discount_rules (
      id, product_id, min_qty, type, value, start_date, end_date, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.productId,
    input.minQty,
    input.type,
    input.value,
    startDate,
    endDate,
    input.active ? 1 : 0,
    now,
    now,
  );

  const created = await getDiscountRuleById(db, id);
  if (!created) throw new Error('Aturan diskon gagal dibaca setelah disimpan.');
  return created;
}

export async function updateDiscountRule(
  db: SQLiteDatabase,
  id: string,
  input: DiscountRuleInput,
): Promise<DiscountRule> {
  const product = await getProductById(db, input.productId);
  if (!product) throw new Error('Produk tidak ditemukan.');

  const startDate = normalizeDate(input.startDate);
  const endDate = normalizeDate(input.endDate);
  const errors = validateRule(
    { minQty: input.minQty, type: input.type, value: input.value, startDate, endDate },
    product.price,
  );
  if (errors.length > 0) throw new Error(errors[0].message);

  await db.runAsync(
    `UPDATE discount_rules
     SET product_id = ?, min_qty = ?, type = ?, value = ?,
         start_date = ?, end_date = ?, is_active = ?, updated_at = ?
     WHERE id = ?`,
    input.productId,
    input.minQty,
    input.type,
    input.value,
    startDate,
    endDate,
    input.active ? 1 : 0,
    new Date().toISOString(),
    id,
  );

  const updated = await getDiscountRuleById(db, id);
  if (!updated) throw new Error('Aturan diskon tidak ditemukan.');
  return updated;
}

export async function setDiscountRuleActive(
  db: SQLiteDatabase,
  id: string,
  active: boolean,
): Promise<void> {
  await db.runAsync(
    'UPDATE discount_rules SET is_active = ?, updated_at = ? WHERE id = ?',
    active ? 1 : 0,
    new Date().toISOString(),
    id,
  );
}

export async function deleteDiscountRule(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM discount_rules WHERE id = ?', id);
}
