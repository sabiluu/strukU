/**
 * Utilitas uang. Semua nominal disimpan sebagai bilangan bulat rupiah
 * (tanpa desimal) untuk menghindari galat floating point.
 */

export type Rupiah = number;

export function assertRupiah(value: number, label = 'nominal'): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} harus bilangan bulat rupiah, diterima: ${value}`);
  }
}

/**
 * Menghitung `amount × percent / 100` dengan pembulatan setengah ke atas.
 * Persen boleh punya maksimal 2 angka desimal (mis. 7,5%).
 */
export function percentOf(amount: Rupiah, percent: number): Rupiah {
  assertRupiah(amount, 'amount');
  const basisPoints = Math.round(percent * 100);
  return Math.floor((amount * basisPoints + 5_000) / 10_000);
}

const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;

/** Format rupiah gaya Indonesia: 54000 → "Rp54.000", -1500 → "-Rp1.500". */
export function formatRupiah(value: Rupiah): string {
  assertRupiah(value);
  const sign = value < 0 ? '-' : '';
  return `${sign}Rp${Math.abs(value).toString().replace(THOUSANDS, '.')}`;
}
