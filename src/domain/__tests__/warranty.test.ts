import { calculateWarrantyExpiry, formatWarrantyLabel, isWarrantyActive } from '../warranty';

describe('calculateWarrantyExpiry', () => {
  it('menghitung garansi dalam hari dan bulan', () => {
    expect(calculateWarrantyExpiry('2026-12-23', 30, 'days')).toBe('2027-01-22');
    expect(calculateWarrantyExpiry('2026-12-23', 12, 'months')).toBe('2027-12-23');
  });

  it('menjaga akhir bulan saat menambah bulan (clamp)', () => {
    expect(calculateWarrantyExpiry('2026-01-31', 1, 'months')).toBe('2026-02-28');
    expect(calculateWarrantyExpiry('2028-01-31', 1, 'months')).toBe('2028-02-29');
  });

  it('mengembalikan null jika durasi 0 atau negatif', () => {
    expect(calculateWarrantyExpiry('2026-12-23', 0, 'days')).toBeNull();
    expect(calculateWarrantyExpiry('2026-12-23', -1, 'months')).toBeNull();
  });

  it('menolak format tanggal tidak valid', () => {
    expect(() => calculateWarrantyExpiry('23-12-2026', 30, 'days')).toThrow(RangeError);
  });
});

describe('isWarrantyActive & formatWarrantyLabel', () => {
  it('memeriksa status garansi secara inklusif', () => {
    expect(isWarrantyActive('2026-12-23', '2026-12-23')).toBe(true);
    expect(isWarrantyActive('2026-12-23', '2026-12-24')).toBe(false);
    expect(isWarrantyActive(null, '2026-12-23')).toBe(false);
  });

  it('memformat label garansi', () => {
    expect(formatWarrantyLabel(0, 'days')).toBe('Tanpa garansi');
    expect(formatWarrantyLabel(14, 'days')).toBe('14 hari');
    expect(formatWarrantyLabel(12, 'months')).toBe('12 bulan');
  });
});
