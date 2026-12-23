import {
  buildReceiptPdfHtml,
  estimateReceiptPdfHeight,
  RECEIPT_PDF_WIDTH,
  type PdfReceiptData,
} from '../receiptHtml';

const baseData: PdfReceiptData = {
  storeName: 'Toko Komputer Ayah',
  storeAddress: 'Jl. Merdeka No. 10',
  storeWhatsapp: '08123456789',
  receiptFooter: 'Terima kasih telah berbelanja.',
  transactionNumber: 'TRX-20261223-001',
  dateTimeLabel: '23/12/2026 14:50',
  customerName: 'Pak Andi',
  items: [
    {
      name: 'Jasa Remote Install <Pro>',
      qty: 1,
      unitPrice: 150_000,
      discount: 0,
      total: 150_000,
      serialNumbers: [],
      warrantyExpiresAt: null,
    },
  ],
  subtotal: 150_000,
  lineDiscount: 0,
  manualDiscount: 0,
  total: 150_000,
  payments: [],
  paidAmount: 0,
  changeAmount: 0,
  remainingAmount: 150_000,
  paymentStatus: 'unpaid',
  paymentInfo: 'BCA 1234567890 a.n. Ayah',
};

describe('buildReceiptPdfHtml', () => {
  it('menghasilkan HTML tagihan belum lunas dengan nama toko dan info pembayaran', () => {
    const html = buildReceiptPdfHtml(baseData);
    expect(html).toContain('Toko Komputer Ayah');
    expect(html).toContain('TAGIHAN · BELUM LUNAS');
    expect(html).toContain('INFO PEMBAYARAN');
    expect(html).toContain('BCA 1234567890 a.n. Ayah');
    expect(html).toContain('Jasa Remote Install &lt;Pro&gt;');
  });

  it('menghasilkan HTML struk lunas tanpa kotak info pembayaran tagihan', () => {
    const html = buildReceiptPdfHtml({
      ...baseData,
      paymentStatus: 'paid',
      payments: [{ method: 'transfer', amount: 150_000 }],
      paidAmount: 150_000,
      remainingAmount: 0,
    });
    expect(html).toContain('TRANSFER');
    expect(html).not.toContain('INFO PEMBAYARAN');
  });

  it('menghitung ukuran halaman PDF 80mm dinamis untuk 1 halaman penuh', () => {
    expect(RECEIPT_PDF_WIDTH).toBe(226);
    const h1 = estimateReceiptPdfHeight(baseData);
    const hMany = estimateReceiptPdfHeight({
      ...baseData,
      items: Array.from({ length: 8 }, () => baseData.items[0]),
    });
    expect(h1).toBeGreaterThanOrEqual(320);
    expect(hMany).toBeGreaterThan(h1);
  });
});
