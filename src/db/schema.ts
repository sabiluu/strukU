import type { SQLiteDatabase } from 'expo-sqlite';

export const DATABASE_NAME = 'struku.db';
export const SCHEMA_VERSION = 3;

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

    if (row.user_version < 2) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS discount_rules (
          id TEXT PRIMARY KEY NOT NULL,
          product_id TEXT NOT NULL REFERENCES products(id),
          min_qty INTEGER NOT NULL CHECK (min_qty >= 2),
          type TEXT NOT NULL CHECK (type IN ('percent', 'amount_per_item', 'fixed_price')),
          value REAL NOT NULL,
          start_date TEXT,
          end_date TEXT,
          is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_discount_rules_product_active
          ON discount_rules (product_id, is_active);

        CREATE TABLE IF NOT EXISTS transactions (
          id TEXT PRIMARY KEY NOT NULL,
          number TEXT NOT NULL UNIQUE,
          customer_name TEXT,
          customer_whatsapp TEXT,
          subtotal INTEGER NOT NULL,
          line_discount INTEGER NOT NULL DEFAULT 0,
          manual_discount INTEGER NOT NULL DEFAULT 0,
          manual_discount_reason TEXT NOT NULL DEFAULT '',
          total INTEGER NOT NULL,
          paid_amount INTEGER NOT NULL DEFAULT 0,
          change_amount INTEGER NOT NULL DEFAULT 0,
          remaining_amount INTEGER NOT NULL DEFAULT 0,
          payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'partial')),
          status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'voided')),
          void_reason TEXT,
          voided_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_transactions_created_at
          ON transactions (created_at DESC);

        CREATE TABLE IF NOT EXISTS transaction_items (
          id TEXT PRIMARY KEY NOT NULL,
          transaction_id TEXT NOT NULL REFERENCES transactions(id),
          product_id TEXT NOT NULL REFERENCES products(id),
          product_type TEXT NOT NULL CHECK (product_type IN ('goods', 'software', 'service')),
          product_name TEXT NOT NULL,
          unit_price INTEGER NOT NULL,
          qty INTEGER NOT NULL CHECK (qty > 0),
          subtotal INTEGER NOT NULL,
          discount INTEGER NOT NULL DEFAULT 0,
          discount_rule_id TEXT,
          total INTEGER NOT NULL,
          warranty_duration INTEGER NOT NULL DEFAULT 0,
          warranty_unit TEXT NOT NULL DEFAULT 'days' CHECK (warranty_unit IN ('days', 'months')),
          warranty_expires_at TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_transaction_items_trx
          ON transaction_items (transaction_id);

        CREATE TABLE IF NOT EXISTS serial_units (
          id TEXT PRIMARY KEY NOT NULL,
          transaction_item_id TEXT NOT NULL REFERENCES transaction_items(id),
          transaction_id TEXT NOT NULL REFERENCES transactions(id),
          product_id TEXT NOT NULL REFERENCES products(id),
          product_name TEXT NOT NULL,
          serial_number TEXT NOT NULL,
          warranty_expires_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_serial_units_serial
          ON serial_units (serial_number COLLATE NOCASE);

        CREATE TABLE IF NOT EXISTS payments (
          id TEXT PRIMARY KEY NOT NULL,
          transaction_id TEXT NOT NULL REFERENCES transactions(id),
          method TEXT NOT NULL CHECK (method IN ('cash', 'transfer', 'qris')),
          amount INTEGER NOT NULL CHECK (amount > 0),
          paid_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_payments_trx
          ON payments (transaction_id);
      `);
    }

    if (row.user_version < 3) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS license_plans (
          id TEXT PRIMARY KEY NOT NULL,
          product_id TEXT NOT NULL REFERENCES products(id),
          name TEXT NOT NULL,
          billing_type TEXT NOT NULL CHECK (billing_type IN ('one_time', 'subscription')),
          duration_months INTEGER,
          price INTEGER NOT NULL CHECK (price >= 0),
          is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_license_plans_product
          ON license_plans (product_id, is_active);

        CREATE TABLE IF NOT EXISTS license_keys (
          id TEXT PRIMARY KEY NOT NULL,
          product_id TEXT NOT NULL REFERENCES products(id),
          plan_id TEXT REFERENCES license_plans(id),
          license_key TEXT UNIQUE,
          status TEXT NOT NULL CHECK (status IN ('available', 'assigned', 'pending_key', 'revoked')),
          transaction_id TEXT REFERENCES transactions(id),
          customer_name TEXT,
          customer_whatsapp TEXT,
          starts_at TEXT,
          expires_at TEXT,
          sent_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_license_keys_product_status
          ON license_keys (product_id, status);

        CREATE INDEX IF NOT EXISTS idx_license_keys_expires_at
          ON license_keys (expires_at);
      `);
    }

    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}
