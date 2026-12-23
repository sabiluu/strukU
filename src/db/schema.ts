import type { SQLiteDatabase } from 'expo-sqlite';

export const DATABASE_NAME = 'struku.db';
export const SCHEMA_VERSION = 1;

export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (row === null) {
    throw new Error('Gagal membaca versi skema database.');
  }
  if (row.user_version > SCHEMA_VERSION) {
    throw new Error(
      `Versi database (${row.user_version}) lebih baru dari yang didukung aplikasi (${SCHEMA_VERSION}).`,
    );
  }
  if (row.user_version === SCHEMA_VERSION) {
    return;
  }

  await db.withTransactionAsync(async () => {
    if (row.user_version < 1) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS store_settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          store_name TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          whatsapp TEXT NOT NULL DEFAULT '',
          receipt_footer TEXT NOT NULL DEFAULT 'Terima kasih atas kunjungan Anda.',
          paper_width INTEGER NOT NULL DEFAULT 58 CHECK (paper_width IN (58, 80)),
          printer_name TEXT,
          printer_address TEXT,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY NOT NULL,
          type TEXT NOT NULL CHECK (type IN ('goods', 'software', 'service')),
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          price INTEGER NOT NULL CHECK (price >= 0),
          stock INTEGER,
          requires_serial INTEGER NOT NULL DEFAULT 0 CHECK (requires_serial IN (0, 1)),
          warranty_duration INTEGER NOT NULL DEFAULT 0 CHECK (warranty_duration >= 0),
          warranty_unit TEXT NOT NULL DEFAULT 'days' CHECK (warranty_unit IN ('days', 'months')),
          software_version TEXT,
          support_duration_months INTEGER,
          is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
          is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_products_active_fav_name
          ON products (is_active, is_favorite DESC, name COLLATE NOCASE);

        CREATE INDEX IF NOT EXISTS idx_products_category
          ON products (category COLLATE NOCASE);

        CREATE TABLE IF NOT EXISTS stock_movements (
          id TEXT PRIMARY KEY NOT NULL,
          product_id TEXT NOT NULL REFERENCES products(id),
          quantity_delta INTEGER NOT NULL,
          reason TEXT NOT NULL CHECK (reason IN ('stock_in', 'sale', 'void_restore', 'adjustment')),
          note TEXT NOT NULL DEFAULT '',
          occurred_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_stock_movements_product
          ON stock_movements (product_id, occurred_at DESC);
      `);

      const now = new Date().toISOString();
      await db.runAsync(
        `INSERT OR IGNORE INTO store_settings (id, store_name, address, whatsapp, receipt_footer, paper_width, updated_at)
         VALUES (1, '', '', '', 'Terima kasih telah berbelanja.', 58, ?)`,
        now,
      );
    }

    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}
