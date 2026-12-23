import type { SQLiteDatabase } from 'expo-sqlite';

export type PaperWidth = 58 | 80;

export interface StoreSettings {
  storeName: string;
  address: string;
  whatsapp: string;
  receiptFooter: string;
  paymentInfo: string;
  paperWidth: PaperWidth;
  printerName: string | null;
  printerAddress: string | null;
  lastBackupAt?: string | null;
}

interface StoreSettingsRow {
  store_name: string;
  address: string;
  whatsapp: string;
  receipt_footer: string;
  payment_info: string;
  paper_width: number;
  printer_name: string | null;
  printer_address: string | null;
  last_backup_at: string | null;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: '',
  address: '',
  whatsapp: '',
  receiptFooter: 'Terima kasih telah berbelanja.',
  paymentInfo: '',
  paperWidth: 58,
  printerName: null,
  printerAddress: null,
};

export async function getStoreSettings(db: SQLiteDatabase): Promise<StoreSettings> {
  const row = await db.getFirstAsync<StoreSettingsRow>(
    `SELECT store_name, address, whatsapp, receipt_footer, payment_info, paper_width,
            printer_name, printer_address, last_backup_at
     FROM store_settings WHERE id = 1`,
  );
  if (!row) return { ...DEFAULT_STORE_SETTINGS };
  return {
    storeName: row.store_name,
    address: row.address,
    whatsapp: row.whatsapp,
    receiptFooter: row.receipt_footer,
    paymentInfo: row.payment_info ?? '',
    paperWidth: row.paper_width === 80 ? 80 : 58,
    printerName: row.printer_name,
    printerAddress: row.printer_address,
    lastBackupAt: row.last_backup_at,
  };
}

export async function recordBackupTimestamp(db: SQLiteDatabase): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    'UPDATE store_settings SET last_backup_at = ?, updated_at = ? WHERE id = 1',
    now,
    now,
  );
}

export async function saveStoreSettings(
  db: SQLiteDatabase,
  settings: StoreSettings,
): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE store_settings
     SET store_name = ?, address = ?, whatsapp = ?, receipt_footer = ?, payment_info = ?,
         paper_width = ?, printer_name = ?, printer_address = ?, updated_at = ?
     WHERE id = 1`,
    settings.storeName.trim(),
    settings.address.trim(),
    settings.whatsapp.trim(),
    settings.receiptFooter.trim(),
    settings.paymentInfo.trim(),
    settings.paperWidth,
    settings.printerName,
    settings.printerAddress,
    now,
  );
}
