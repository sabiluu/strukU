import { formatRupiah, percentOf } from '../money';
import { formatDocumentNumber, toLocalDateString } from '../numbering';

describe('formatRupiah', () => {
  it.each`
    value         | expected
    ${0}          | ${'Rp0'}
    ${500}        | ${'Rp500'}
    ${54_000}     | ${'Rp54.000'}
    ${12_500_000} | ${'Rp12.500.000'}
    ${-1_500}     | ${'-Rp1.500'}
  `('$value → $expected', ({ value, expected }) => {
    expect(formatRupiah(value)).toBe(expected);
  });
});

describe('percentOf', () => {
  it('membulatkan setengah ke atas', () => {
    expect(percentOf(29_997, 10)).toBe(3_000); // 2.999,7
    expect(percentOf(25, 10)).toBe(3); // 2,5
    expect(percentOf(24, 10)).toBe(2); // 2,4
  });

  it('mendukung persen desimal', () => {
    expect(percentOf(100_000, 7.5)).toBe(7_500);
  });
});

describe('formatDocumentNumber', () => {
  const date = new Date(2026, 11, 23, 14, 30);

  it('membuat nomor transaksi dan service', () => {
    expect(formatDocumentNumber('TRX', date, 1)).toBe('TRX-20261223-001');
    expect(formatDocumentNumber('SRV', date, 42)).toBe('SRV-20261223-042');
  });

  it('menolak nomor urut tidak valid', () => {
    expect(() => formatDocumentNumber('TRX', date, 0)).toThrow(RangeError);
  });

  it('memakai tanggal lokal', () => {
    expect(toLocalDateString(date)).toBe('2026-12-23');
  });
});
