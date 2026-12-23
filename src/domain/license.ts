import { formatRupiah, type Rupiah } from './money';
import { calculateWarrantyExpiry } from './warranty';

/**
 * Logika lisensi software (PRD F7):
 * - Paket sekali bayar atau langganan (durasi bulan).
 * - Parsing & deduplikasi impor kunci lisensi.
 * - Pengingat H-7 dan H-1 sebelum habis.
 * - Perpanjangan memperpanjang masa aktif pada kunci yang sama.
 */

export type LicenseBillingType = 'one_time' | 'subscription';
export type LicenseKeyStatus = 'available' | 'assigned' | 'pending_key' | 'revoked';
export type ExpiryAlertLevel = 'expired' | 'due_1d' | 'due_7d' | 'ok';

export interface LicensePlanInput {
  productId: string;
  name: string;
  billingType: LicenseBillingType;
  durationMonths: number | null;
  price: Rupiah;
}

export interface ParsedKeyBatch {
  keys: string[];
  duplicateInBatch: string[];
}

/** Memisahkan daftar kunci per baris, menghapus kosong dan duplikat dalam satu batch. */
export function parseLicenseKeyBatch(rawText: string): ParsedKeyBatch {
  const seen = new Set<string>();
  const keys: string[] = [];
  const duplicateInBatch: string[] = [];

  for (const line of rawText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const norm = trimmed.toUpperCase();
    if (seen.has(norm)) {
      duplicateInBatch.push(trimmed);
    } else {
      seen.add(norm);
      keys.push(trimmed);
    }
  }

  return { keys, duplicateInBatch };
}

export function validateLicensePlanInput(input: LicensePlanInput): string | null {
  if (!input.productId) return 'Produk software wajib dipilih.';
  if (!input.name.trim()) return 'Nama paket wajib diisi.';
  if (!Number.isSafeInteger(input.price) || input.price < 0) {
    return 'Harga paket harus bilangan bulat rupiah ≥ Rp0.';
  }
  if (input.billingType === 'subscription') {
    if (!Number.isInteger(input.durationMonths) || (input.durationMonths ?? 0) < 1) {
      return 'Durasi langganan minimal 1 bulan.';
    }
  }
  return null;
}

export function calculateSubscriptionExpiry(startDateYmd: string, durationMonths: number): string {
  const expires = calculateWarrantyExpiry(startDateYmd, durationMonths, 'months');
  if (!expires) {
    throw new RangeError('Durasi langganan harus lebih dari 0 bulan.');
  }
  return expires;
}

/**
 * Memperpanjang tanggal berakhir langganan:
 * jika masih aktif, dihitung dari tanggal berakhir saat ini; jika sudah lewat, dari hari ini.
 */
export function extendSubscriptionExpiry(
  currentExpiresAtYmd: string | null,
  todayYmd: string,
  durationMonths: number,
): string {
  const baseDate =
    currentExpiresAtYmd && currentExpiresAtYmd > todayYmd ? currentExpiresAtYmd : todayYmd;
  return calculateSubscriptionExpiry(baseDate, durationMonths);
}

function daysBetweenYmd(fromYmd: string, toYmd: string): number {
  const parse = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map((n) => Number.parseInt(n, 10));
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((parse(toYmd) - parse(fromYmd)) / 86_400_000);
}

/** Level pengingat sesuai PRD F7.6 (H-7 dan H-1). */
export function getExpiryAlertLevel(
  expiresAtYmd: string | null,
  todayYmd: string,
): ExpiryAlertLevel | null {
  if (!expiresAtYmd) return null;
  const daysLeft = daysBetweenYmd(todayYmd, expiresAtYmd);
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= 1) return 'due_1d';
  if (daysLeft <= 7) return 'due_7d';
  return 'ok';
}

export interface DigitalLicenseMessageParams {
  storeName: string;
  productName: string;
  planName?: string | null;
  licenseKey: string;
  customerName?: string | null;
  expiresAt?: string | null;
  transactionNumber?: string | null;
}

/** Pesan digital untuk mengirim kunci lisensi (PRD F7.5: tidak dicetak di kertas). */
export function formatDigitalLicenseMessage(params: DigitalLicenseMessageParams): string {
  const lines = [
    `*${params.storeName || 'strukU'} — Lisensi Software*`,
    '',
    `Produk : ${params.productName}`,
  ];
  if (params.planName) lines.push(`Paket  : ${params.planName}`);
  if (params.customerName) lines.push(`Pembeli: ${params.customerName}`);
  if (params.transactionNumber) lines.push(`No TRX : ${params.transactionNumber}`);
  lines.push(`Kunci  : ${params.licenseKey}`);
  lines.push(
    params.expiresAt ? `Berlaku s/d: ${params.expiresAt}` : 'Masa aktif : Sekali bayar (selamanya)',
  );
  lines.push('', 'Simpan kunci lisensi ini dengan aman. Terima kasih!');
  return lines.join('\n');
}

export function formatPlanLabel(
  billingType: LicenseBillingType,
  durationMonths: number | null,
  price: Rupiah,
): string {
  const dur =
    billingType === 'one_time'
      ? 'Sekali bayar'
      : durationMonths === 12
        ? 'Tahunan (12 bln)'
        : `${durationMonths ?? 1} bulan`;
  return `${dur} · ${formatRupiah(price)}`;
}
