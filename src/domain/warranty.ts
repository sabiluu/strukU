import type { WarrantyUnit } from './product';

/**
 * Perhitungan masa garansi barang (PRD F6.2).
 * Menggunakan tanggal lokal `YYYY-MM-DD` agar tidak terpengaruh zona waktu.
 */

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) {
    throw new RangeError(`Format tanggal tidak valid (harus YYYY-MM-DD): ${ymd}`);
  }
  return {
    year: Number.parseInt(match[1], 10),
    month: Number.parseInt(match[2], 10),
    day: Number.parseInt(match[3], 10),
  };
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Menghitung tanggal berakhir garansi dari tanggal transaksi. Mengembalikan null jika durasi <= 0. */
export function calculateWarrantyExpiry(
  saleDateYmd: string,
  duration: number,
  unit: WarrantyUnit,
): string | null {
  if (!Number.isInteger(duration) || duration <= 0) return null;
  const { year, month, day } = parseYmd(saleDateYmd);

  if (unit === 'days') {
    const d = new Date(Date.UTC(year, month - 1, day + duration));
    return formatYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  // Penambahan bulan dengan clamp akhir bulan (mis. 31 Jan + 1 bulan → 28/29 Feb).
  const totalMonths = year * 12 + (month - 1) + duration;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIndex = totalMonths % 12;
  const lastDayOfMonth = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfMonth);
  return formatYmd(targetYear, targetMonthIndex + 1, clampedDay);
}

export function isWarrantyActive(expiresAtYmd: string | null, todayYmd: string): boolean {
  if (!expiresAtYmd) return false;
  return todayYmd <= expiresAtYmd;
}

export function formatWarrantyLabel(duration: number, unit: WarrantyUnit): string {
  if (duration <= 0) return 'Tanpa garansi';
  return `${duration} ${unit === 'days' ? 'hari' : 'bulan'}`;
}
