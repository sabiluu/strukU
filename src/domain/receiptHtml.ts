import { formatRupiah } from './money';
import { PAYMENT_METHOD_LABELS, type ReceiptData } from './receipt';

/**
 * Generator HTML untuk Struk Digital PDF bergaya struk kasir asli
 * (seperti e-receipt Alfagift / Indomaret / Alfamart):
 * - Proporsi kertas struk 80 mm (226 pt ≈ 80 mm @ 72 DPI), 1 halaman penuh.
 * - Hitam di atas putih, tipografi monospasi tajam, garis pemisah klasik.
 * - Tanpa pill warna-warni atau kartu pastel.
 */

export const RECEIPT_PDF_WIDTH = 226;

export interface PdfReceiptData extends ReceiptData {
  /** Status pembayaran: 'paid' (Lunas) atau 'unpaid' / 'partial' (Tagihan). */
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  /** Info rekening / pembayaran toko untuk ditampilkan saat status Tagihan (opsional). */
  paymentInfo?: string | null;
}

/** Menghitung tinggi halaman PDF (pt) secara dinamis agar pas 1 halaman penuh. */
export function estimateReceiptPdfHeight(data: PdfReceiptData): number {
  let height = 215;
  if (data.storeAddress.trim()) height += 16;
  if (data.storeWhatsapp.trim()) height += 13;
  if (data.customerName?.trim()) height += 14;

  for (const item of data.items) {
    height += 28;
    if (item.name.length > 26) height += 13;
    if (item.discount > 0) height += 14;
    height += item.serialNumbers.length * 13;
    if (item.warrantyExpiresAt) height += 13;
  }

  if (data.lineDiscount + data.manualDiscount > 0) height += 32;
  height += data.payments.length * 15;
  if (data.changeAmount > 0) height += 15;
  if (data.remainingAmount > 0) height += 16;

  const isTagihan = !data.isVoided && data.paymentStatus !== 'paid';
  if (isTagihan && data.paymentInfo?.trim()) {
    const lines = data.paymentInfo.trim().split(/\r?\n/).length;
    height += 32 + lines * 14;
  }

  if (data.receiptFooter.trim()) height += 30;
  return Math.max(height, 320);
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatPlainNumber(value: number): string {
  return formatRupiah(value).replace(/^(-?)Rp/, '$1');
}

export function buildReceiptPdfHtml(data: PdfReceiptData): string {
  const isTagihan = !data.isVoided && data.paymentStatus !== 'paid';
  const statusLine = data.isVoided
    ? '*** TRANSAKSI DIBATALKAN ***'
    : isTagihan
      ? '*** TAGIHAN · BELUM LUNAS ***'
      : 'STRUK LUNAS';

  const itemsHtml = data.items
    .map((item) => {
      const lineTotal = item.unitPrice * item.qty;
      const discountRow =
        item.discount > 0
          ? `<div class="row indent"><span>Disc. Grosir</span><span>-${escapeHtml(formatPlainNumber(item.discount))}</span></div>`
          : '';
      const serialRows = item.serialNumbers
        .map((sn) => `<div class="sub indent">SN: ${escapeHtml(sn)}</div>`)
        .join('');
      const warrantyRow = item.warrantyExpiresAt
        ? `<div class="sub indent">Garansi s/d ${escapeHtml(item.warrantyExpiresAt)}</div>`
        : '';

      return `
        <div class="item">
          <div class="item-name">${escapeHtml(item.name)}</div>
          <div class="row indent">
            <span>${item.qty} x ${escapeHtml(formatPlainNumber(item.unitPrice))}</span>
            <span>${escapeHtml(formatPlainNumber(lineTotal))}</span>
          </div>
          ${discountRow}
          ${serialRows}
          ${warrantyRow}
        </div>
      `;
    })
    .join('');

  const totalDiscount = data.lineDiscount + data.manualDiscount;
  const discountSummaryHtml =
    totalDiscount > 0
      ? `
        <div class="row"><span>Subtotal</span><span>${escapeHtml(formatPlainNumber(data.subtotal))}</span></div>
        ${data.lineDiscount > 0 ? `<div class="row"><span>Disc. Grosir</span><span>-${escapeHtml(formatPlainNumber(data.lineDiscount))}</span></div>` : ''}
        ${data.manualDiscount > 0 ? `<div class="row"><span>Disc. Manual</span><span>-${escapeHtml(formatPlainNumber(data.manualDiscount))}</span></div>` : ''}
      `
      : '';

  const paymentsHtml = data.payments
    .map(
      (p) =>
        `<div class="row"><span>${escapeHtml(PAYMENT_METHOD_LABELS[p.method].toUpperCase())}</span><span>${escapeHtml(formatPlainNumber(p.amount))}</span></div>`,
    )
    .join('');

  const paymentInfoHtml =
    isTagihan && data.paymentInfo?.trim()
      ? `
        <div class="rule"></div>
        <div class="pay-info">
          <div class="pay-info-head">INFO PEMBAYARAN</div>
          <div>${escapeHtml(data.paymentInfo.trim()).replaceAll('\n', '<br/>')}</div>
        </div>
      `
      : '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    @page { margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      background: #FFFFFF;
      color: #111111;
      font-family: "Courier New", Courier, ui-monospace, Menlo, Consolas, monospace;
      font-size: 10px;
      line-height: 1.38;
    }
    .sheet {
      width: 100%;
      padding: 14px 12px 16px;
    }
    .center { text-align: center; }
    .store-name {
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      margin: 0;
    }
    .store-sub {
      font-size: 9.5px;
      margin-top: 2px;
    }
    .rule-double {
      border-top: 1.5px solid #111111;
      border-bottom: 1px solid #111111;
      height: 4px;
      margin: 8px 0;
    }
    .rule {
      border-top: 1px dashed #222222;
      margin: 7px 0;
    }
    .status {
      text-align: center;
      font-weight: 700;
      font-size: 10px;
      letter-spacing: 0.3px;
      padding: 3px 0;
      border: 1px solid #111111;
      margin: 6px 0;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 6px;
    }
    .indent { padding-left: 8px; }
    .item { margin-bottom: 5px; }
    .item:last-child { margin-bottom: 0; }
    .item-name { font-weight: 700; word-break: break-word; }
    .sub { font-size: 9px; color: #333333; }
    .total-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 12px;
      font-weight: 700;
      margin: 4px 0;
    }
    .bold { font-weight: 700; }
    .pay-info { font-size: 9.5px; }
    .pay-info-head { font-weight: 700; margin-bottom: 2px; }
    .footer {
      text-align: center;
      font-size: 9.5px;
      margin-top: 4px;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="center">
      <div class="store-name">${escapeHtml(data.storeName || 'strukU')}</div>
      ${data.storeAddress.trim() ? `<div class="store-sub">${escapeHtml(data.storeAddress.trim())}</div>` : ''}
      ${data.storeWhatsapp.trim() ? `<div class="store-sub">WA: ${escapeHtml(data.storeWhatsapp.trim())}</div>` : ''}
    </div>

    <div class="rule-double"></div>

    <div class="row"><span>No.</span><span>${escapeHtml(data.transactionNumber)}</span></div>
    <div class="row"><span>Tgl</span><span>${escapeHtml(data.dateTimeLabel)}</span></div>
    ${data.customerName?.trim() ? `<div class="row"><span>Plg</span><span>${escapeHtml(data.customerName.trim())}</span></div>` : ''}

    ${isTagihan || data.isVoided ? `<div class="status">${statusLine}</div>` : ''}

    <div class="rule"></div>

    ${itemsHtml}

    <div class="rule"></div>

    ${discountSummaryHtml}
    <div class="total-row">
      <span>${isTagihan ? 'TOTAL TAGIHAN' : 'TOTAL'}</span>
      <span>${escapeHtml(formatRupiah(data.total))}</span>
    </div>

    ${paymentsHtml}
    ${data.changeAmount > 0 ? `<div class="row"><span>KEMBALI</span><span>${escapeHtml(formatPlainNumber(data.changeAmount))}</span></div>` : ''}
    ${data.remainingAmount > 0 ? `<div class="row bold"><span>SISA TAGIHAN</span><span>${escapeHtml(formatRupiah(data.remainingAmount))}</span></div>` : ''}

    ${paymentInfoHtml}

    ${data.receiptFooter.trim() ? `<div class="rule"></div><div class="footer">${escapeHtml(data.receiptFooter.trim())}</div>` : ''}
    <div class="footer" style="margin-top:6px;">================================</div>
  </div>
</body>
</html>`;
}
