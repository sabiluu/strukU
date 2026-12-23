import { formatReceiptText, getColumnsForWidth, type ReceiptData } from '../receipt';

const sampleReceipt: ReceiptData = {
  storeName: 'Toko Komputer Maju',
  storeAddress: 'Jl. Merdeka No. 10, Bandung',
  storeWhatsapp: '08123456789',
  receiptFooter: 'Terima kasih telah berbelanja.',
  transactionNumber: 'TRX-20261223-001',
  dateTimeLabel: '23/12/2026 13:20',
  customerName: 'Budi',
  items: [
    {
      name: 'Flashdisk 32GB',
      qty: 6,
      unitPrice: 10_000,
      discount: 6_000,
      total: 54_000,
      serialNumbers: [],
      warrantyExpiresAt: null,
    },
    {
      name: 'SSD SATA 256GB',
      qty: 1,
      unitPrice: 350_000,
      discount: 0,
      total: 350_000,
      serialNumbers: ['SN-SSD-001'],
      warrantyExpiresAt: '2027-12-23',
    },
  ],
  subtotal: 410_000,
  lineDiscount: 6_000,
  manualDiscount: 0,
  total: 404_000,
  payments: [{ method: 'cash', amount: 450_000 }],
  paidAmount: 450_000,
  changeAmount: 46_000,
  remainingAmount: 0,
};

describe('formatReceiptText', () => {
  it('tidak melebihi 32 karakter per baris untuk kertas 58 mm', () => {
    const text = formatReceiptText(sampleReceipt, 58);
    expect(getColumnsForWidth(58)).toBe(32);
    for (const line of text.split('\n')) {
      expect(line.length).toBeLessThanOrEqual(32);
    }
    expect(text).toContain('TRX-20261223-001');
    expect(text).toContain('SN: SN-SSD-001');
    expect(text).toContain('Garansi s/d 2027-12-23');
    expect(text).toContain('Rp404.000');
    expect(text).toContain('Kembalian');
  });

  it('tidak melebihi 48 karakter per baris untuk kertas 80 mm', () => {
    const text = formatReceiptText(sampleReceipt, 80);
    expect(getColumnsForWidth(80)).toBe(48);
    for (const line of text.split('\n')) {
      expect(line.length).toBeLessThanOrEqual(48);
    }
  });

  it('menampilkan tanda dibatalkan saat transaksi void', () => {
    const text = formatReceiptText({ ...sampleReceipt, isVoided: true }, 58);
    expect(text).toContain('TRANSAKSI DIBATALKAN');
  });
});
