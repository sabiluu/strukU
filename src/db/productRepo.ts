import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  validateProductInput,
  validateStockIn,
  type Product,
  type ProductInput,
  type ProductType,
  type StockMovement,
  type WarrantyUnit,
} from '@/domain';

interface ProductRow {
  id: string;
  type: ProductType;
  name: string;
  category: string;
  price: number;
  stock: number | null;
  requires_serial: number;
  warranty_duration: number;
  warranty_unit: WarrantyUnit;
  software_version: string | null;
  support_duration_months: number | null;
  is_favorite: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface StockMovementRow {
  id: string;
  product_id: string;
  quantity_delta: number;
  reason: StockMovement['reason'];
  note: string;
  occurred_at: string;
}

function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    category: row.category,
    price: row.price,
    stock: row.stock,
    requiresSerial: row.requires_serial === 1,
    warrantyDuration: row.warranty_duration,
    warrantyUnit: row.warranty_unit,
    softwareVersion: row.software_version,
    supportDurationMonths: row.support_duration_months,
    isFavorite: row.is_favorite === 1,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMovement(row: StockMovementRow): StockMovement {
  return {
    id: row.id,
    productId: row.product_id,
    quantityDelta: row.quantity_delta,
    reason: row.reason,
    note: row.note,
    occurredAt: row.occurred_at,
  };
}

export async function listProducts(
  db: SQLiteDatabase,
  options: { includeArchived?: boolean } = {},
): Promise<Product[]> {
  const where = options.includeArchived ? '' : 'WHERE is_active = 1';
  const rows = await db.getAllAsync<ProductRow>(
    `SELECT * FROM products ${where} ORDER BY is_favorite DESC, name COLLATE NOCASE ASC`,
  );
  return rows.map(mapProduct);
}

export async function getProductById(db: SQLiteDatabase, id: string): Promise<Product | null> {
  const row = await db.getFirstAsync<ProductRow>('SELECT * FROM products WHERE id = ?', id);
  return row ? mapProduct(row) : null;
}

export async function createProduct(db: SQLiteDatabase, input: ProductInput): Promise<Product> {
  const errors = validateProductInput(input);
  if (errors.length > 0) {
    throw new Error(errors[0].message);
  }

  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  const isGoods = input.type === 'goods';
  const isSoftware = input.type === 'software';
  const initialStock = isGoods ? (input.stock ?? 0) : null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO products (
        id, type, name, category, price, stock, requires_serial,
        warranty_duration, warranty_unit, software_version, support_duration_months,
        is_favorite, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      id,
      input.type,
      input.name.trim(),
      input.category.trim(),
      input.price,
      initialStock,
      isGoods && input.requiresSerial ? 1 : 0,
      isGoods ? (input.warrantyDuration ?? 0) : 0,
      isGoods ? (input.warrantyUnit ?? 'days') : 'days',
      isSoftware ? input.softwareVersion?.trim() || null : null,
      isSoftware ? (input.supportDurationMonths ?? null) : null,
      input.isFavorite ? 1 : 0,
      now,
      now,
    );

    if (isGoods && initialStock !== null && initialStock > 0) {
      await db.runAsync(
        `INSERT INTO stock_movements (id, product_id, quantity_delta, reason, note, occurred_at)
         VALUES (?, ?, ?, 'stock_in', 'Stok awal', ?)`,
        Crypto.randomUUID(),
        id,
        initialStock,
        now,
      );
    }
  });

  const created = await getProductById(db, id);
  if (!created) throw new Error('Produk gagal dibaca setelah disimpan.');
  return created;
}

export async function updateProduct(
  db: SQLiteDatabase,
  id: string,
  input: ProductInput,
): Promise<Product> {
  const errors = validateProductInput(input);
  if (errors.length > 0) {
    throw new Error(errors[0].message);
  }

  const now = new Date().toISOString();
  const isGoods = input.type === 'goods';
  const isSoftware = input.type === 'software';

  await db.runAsync(
    `UPDATE products
     SET name = ?, category = ?, price = ?, requires_serial = ?,
         warranty_duration = ?, warranty_unit = ?,
         software_version = ?, support_duration_months = ?,
         is_favorite = ?, updated_at = ?
     WHERE id = ?`,
    input.name.trim(),
    input.category.trim(),
    input.price,
    isGoods && input.requiresSerial ? 1 : 0,
    isGoods ? (input.warrantyDuration ?? 0) : 0,
    isGoods ? (input.warrantyUnit ?? 'days') : 'days',
    isSoftware ? input.softwareVersion?.trim() || null : null,
    isSoftware ? (input.supportDurationMonths ?? null) : null,
    input.isFavorite ? 1 : 0,
    now,
    id,
  );

  const updated = await getProductById(db, id);
  if (!updated) throw new Error('Produk tidak ditemukan.');
  return updated;
}

export async function setProductArchived(
  db: SQLiteDatabase,
  id: string,
  archived: boolean,
): Promise<void> {
  await db.runAsync(
    'UPDATE products SET is_active = ?, updated_at = ? WHERE id = ?',
    archived ? 0 : 1,
    new Date().toISOString(),
    id,
  );
}

export async function toggleProductFavorite(
  db: SQLiteDatabase,
  id: string,
  isFavorite: boolean,
): Promise<void> {
  await db.runAsync(
    'UPDATE products SET is_favorite = ?, updated_at = ? WHERE id = ?',
    isFavorite ? 1 : 0,
    new Date().toISOString(),
    id,
  );
}

/**
 * Mencatat stok masuk secara atomik (PRD F2.2).
 * Hanya berlaku untuk produk berjenis barang (`goods`).
 */
export async function recordStockIn(
  db: SQLiteDatabase,
  productId: string,
  quantity: number,
  note = '',
): Promise<void> {
  const err = validateStockIn(quantity);
  if (err) throw new Error(err);

  const product = await getProductById(db, productId);
  if (!product) throw new Error('Produk tidak ditemukan.');
  if (product.type !== 'goods') {
    throw new Error('Stok hanya berlaku untuk produk jenis barang.');
  }

  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE products SET stock = COALESCE(stock, 0) + ?, updated_at = ? WHERE id = ?',
      quantity,
      now,
      productId,
    );
    await db.runAsync(
      `INSERT INTO stock_movements (id, product_id, quantity_delta, reason, note, occurred_at)
       VALUES (?, ?, ?, 'stock_in', ?, ?)`,
      Crypto.randomUUID(),
      productId,
      quantity,
      note.trim(),
      now,
    );
  });
}

export async function listStockMovements(
  db: SQLiteDatabase,
  productId: string,
  limit = 30,
): Promise<StockMovement[]> {
  const rows = await db.getAllAsync<StockMovementRow>(
    `SELECT * FROM stock_movements
     WHERE product_id = ?
     ORDER BY occurred_at DESC
     LIMIT ?`,
    productId,
    limit,
  );
  return rows.map(mapMovement);
}
