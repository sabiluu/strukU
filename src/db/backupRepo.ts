import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';

import { toLocalDateString } from '@/domain';

import { SCHEMA_VERSION } from './schema';
import { recordBackupTimestamp } from './settingsRepo';

/**
 * Cadangan & pulihkan data terenkripsi AES-256-GCM (PRD F12).
 * Format file: `.strukU-backup` berisi amplop JSON + payload terenkripsi base64.
 */

const BACKUP_FORMAT = 'strukU-backup';
const BACKUP_TABLES = [
  'store_settings',
  'products',
  'stock_movements',
  'discount_rules',
  'transactions',
  'transaction_items',
  'serial_units',
  'payments',
  'license_plans',
  'license_keys',
  'service_orders',
  'service_status_logs',
] as const;

type BackupTable = (typeof BACKUP_TABLES)[number];

interface BackupEnvelope {
  format: string;
  version: number;
  schemaVersion: number;
  createdAt: string;
  salt: string;
  payload: string;
}

type BackupData = Record<BackupTable, Record<string, string | number | null>[]>;

async function deriveKeyHex(passphrase: string, salt: string): Promise<string> {
  let state = `struku:backup:v1:${salt}:${passphrase}`;
  for (let i = 0; i < 64; i += 1) {
    state = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${state}:${salt}`);
  }
  return state;
}

function randomSaltHex(): string {
  const bytes = Crypto.getRandomBytes(16);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function exportEncryptedBackup(
  db: SQLiteDatabase,
  passphrase: string,
): Promise<{ fileName: string; fileUri: string }> {
  if (passphrase.trim().length < 4) {
    throw new Error('Kata sandi cadangan minimal 4 karakter.');
  }

  const data = {} as BackupData;
  for (const table of BACKUP_TABLES) {
    data[table] = await db.getAllAsync<Record<string, string | number | null>>(
      `SELECT * FROM ${table}`,
    );
  }

  const salt = randomSaltHex();
  const keyHex = await deriveKeyHex(passphrase.trim(), salt);
  const key = await Crypto.AESEncryptionKey.import(keyHex, 'hex');
  const plaintextBytes = new TextEncoder().encode(JSON.stringify(data));
  const sealed = await Crypto.aesEncryptAsync(plaintextBytes, key);
  const payload = await sealed.combined('base64');

  const now = new Date();
  const envelope: BackupEnvelope = {
    format: BACKUP_FORMAT,
    version: 1,
    schemaVersion: SCHEMA_VERSION,
    createdAt: now.toISOString(),
    salt,
    payload,
  };

  const fileName = `strukU-${toLocalDateString(now)}.strukU-backup`;
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(JSON.stringify(envelope));

  await recordBackupTimestamp(db);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      dialogTitle: 'Simpan / Bagikan Cadangan strukU',
      mimeType: 'application/octet-stream',
    });
  }

  return { fileName, fileUri: file.uri };
}

export async function restoreEncryptedBackup(
  db: SQLiteDatabase,
  fileUri: string,
  passphrase: string,
): Promise<void> {
  if (!passphrase.trim()) {
    throw new Error('Masukkan kata sandi cadangan.');
  }

  const file = new File(fileUri);
  const raw = await file.text();

  let envelope: BackupEnvelope;
  try {
    envelope = JSON.parse(raw) as BackupEnvelope;
  } catch {
    throw new Error('File cadangan rusak atau bukan format .strukU-backup.');
  }

  if (envelope.format !== BACKUP_FORMAT || !envelope.salt || !envelope.payload) {
    throw new Error('Format file cadangan tidak dikenali.');
  }

  let data: BackupData;
  try {
    const keyHex = await deriveKeyHex(passphrase.trim(), envelope.salt);
    const key = await Crypto.AESEncryptionKey.import(keyHex, 'hex');
    const sealed = Crypto.AESSealedData.fromCombined(envelope.payload);
    const decryptedBytes = await Crypto.aesDecryptAsync(sealed, key);
    const jsonText = new TextDecoder().decode(decryptedBytes);
    data = JSON.parse(jsonText) as BackupData;
  } catch {
    throw new Error('Gagal membuka cadangan. Periksa kembali kata sandi Anda.');
  }

  await db.withTransactionAsync(async () => {
    // Hapus dalam urutan terbalik untuk menghormati foreign key
    for (const table of [...BACKUP_TABLES].reverse()) {
      await db.runAsync(`DELETE FROM ${table}`);
    }

    // Sisipkan kembali dalam urutan dependensi
    for (const table of BACKUP_TABLES) {
      const rows = data[table] ?? [];
      for (const row of rows) {
        const columns = Object.keys(row);
        if (columns.length === 0) continue;
        const placeholders = columns.map(() => '?').join(', ');
        const values = columns.map((col) => row[col]);
        await db.runAsync(
          `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`,
          values,
        );
      }
    }
  });
}
