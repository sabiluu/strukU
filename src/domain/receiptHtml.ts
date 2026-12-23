import { formatRupiah } from './money';
import { PAYMENT_METHOD_LABELS, type ReceiptData } from './receipt';

/**
 * Generator HTML untuk Struk Digital PDF 1 halaman penuh (gaya Alfagift / Indomaret).
 * Menggunakan ukuran halaman ramping (width 300 pt, height dinamis) agar struk
 * mengisi penuh halaman PDF tanpa ruang kosong raksasa seperti kertas A4.
 */

export const RECEIPT_PDF_WIDTH = 300;

export interface PdfReceiptData extends ReceiptData {
  /** Status pembayaran: 'paid' (Lunas) atau 'unpaid' / 'partial' (Tagihan). */
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  /** Info rekening / pembayaran toko untuk ditampilkan saat status Tagihan (opsional). */
  paymentInfo?: string | null;
}

/** Menghitung tinggi halaman PDF (pt) secara dinamis agar selalu pas 1 halaman penuh. */
export function estimateReceiptPdfHeight(data: PdfReceiptData): number {
  let height = 270; // header toko + badge + meta + total + footer
  if (data.storeAddress.trim()) height += 20;
  if (data.storeWhatsapp.trim()) height += 16;
  if (data.customerName?.trim()) height += 18;

  for (const item of data.items) {
    height += 42;
    if (item.name.length > 28) height += 16;
    if (item.discount > 0) height += 18;
    height += item.serialNumbers.length * 15;
    if (item.warrantyExpiresAt) height += 15;
  }

  if (data.lineDiscount + data.manualDiscount > 0) height += 42;
  height += data.payments.length * 20;
  if (data.changeAmount > 0) height += 20;
  if (data.remainingAmount > 0) height += 22;

  const isTagihan = !data.isVoided && data.paymentStatus !== 'paid';
  if (isTagihan && data.paymentInfo?.trim()) {
    const lines = data.paymentInfo.trim().split(/\r?\n/).length;
    height += 54 + lines * 16;
  }

  if (data.receiptFooter.trim()) height += 36;
  return Math.max(height, 420);
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildReceiptPdfHtml(data: PdfReceiptData): string {
  const isTagihan = !data.isVoided && data.paymentStatus !== 'paid';
  const accentColor = data.isVoided ? '#B91C1C' : isTagihan ? '#B45309' : '#0F766E';
  const badgeText = data.isVoided
    ? 'TRANSAKSI DIBATALKAN'
    : isTagihan
      ? 'TAGIHAN · BELUM LUNAS'
      : 'STRUK LUNAS';
  const badgeBg = data.isVoided ? '#FEE2E2' : isTagihan ? '#FEF3C7' : '#E6F4F1';

  const itemsHtml = data.items
    .map((item) => {
      const lineTotal = item.unitPrice * item.qty;
      const discountRow =
        item.discount > 0
          ? `<div class="sub-row discount"><span>Diskon grosir</span><span class="num">-${escapeHtml(formatRupiah(item.discount))}</span></div>`
          : '';
      const serialRows = item.serialNumbers
        .map((sn) => `<div class="meta-line">SN: ${escapeHtml(sn)}</div>`)
        .join('');
      const warrantyRow = item.warrantyExpiresAt
        ? `<div class="meta-line">Garansi s/d ${escapeHtml(item.warrantyExpiresAt)}</div>`
        : '';

      return `
        <div class="item">
          <div class="item-name">${escapeHtml(item.name)}</div>
          <div class="sub-row">
            <span class="muted">${item.qty} × ${escapeHtml(formatRupiah(item.unitPrice))}</span>
            <span class="num">${escapeHtml(formatRupiah(lineTotal))}</span>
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
        <div class="row"><span class="muted">Subtotal</span><span class="num">${escapeHtml(formatRupiah(data.subtotal))}</span></div>
        ${data.lineDiscount > 0 ? `<div class="row discount"><span>Diskon grosir</span><span class="num">-${escapeHtml(formatRupiah(data.lineDiscount))}</span></div>` : ''}
        ${data.manualDiscount > 0 ? `<div class="row discount"><span>Diskon manual</span><span class="num">-${escapeHtml(formatRupiah(data.manualDiscount))}</span></div>` : ''}
      `
      : '';

  const paymentsHtml = data.payments
    .map(
      (p) =>
        `<div class="row"><span class="muted">${escapeHtml(PAYMENT_METHOD_LABELS[p.method])}</span><span class="num">${escapeHtml(formatRupiah(p.amount))}</span></div>`,
    )
    .join('');

  const paymentInfoHtml =
    isTagihan && data.paymentInfo?.trim()
      ? `
        <div class="payment-box">
          <div class="payment-box-title">INFO PEMBAYARAN</div>
          <div class="payment-box-body">${escapeHtml(data.paymentInfo.trim()).replaceAll('\n', '<br/>')}</div>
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
      color: #14171A;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    .accent-bar {
      width: 100%;
      height: 8px;
      background: ${accentColor};
    }
    .receipt {
      width: 100%;
      padding: 18px 18px 22px;
    }
    .center { text-align: center; }
    .store-name {
      font-size: 21px;
      font-weight: 800;
      letter-spacing: -0.3px;
      margin: 0;
      color: #14171A;
    }
    .store-meta {
      font-size: 12px;
      color: #4B5563;
      margin-top: 3px;
      line-height: 1.4;
    }
    .badge {
      display: inline-block;
      margin-top: 10px;
      padding: 5px 14px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.7px;
      background: ${badgeBg};
      color: ${accentColor};
    }
    .divider {
      border-top: 1.5px dashed #D1CBC0;
      margin: 14px 0;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      margin-top: 3px;
    }
    .meta-label { color: #6B7280; }
    .meta-val { color: #14171A; font-weight: 700; text-align: right; }
    .item { margin-bottom: 10px; }
    .item:last-child { margin-bottom: 0; }
    .item-name { font-size: 13.5px; font-weight: 700; color: #14171A; }
    .sub-row, .row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 12.5px;
      margin-top: 2px;
    }
    .row { font-size: 13px; margin-top: 4px; }
    .muted { color: #4B5563; }
    .num { font-variant-numeric: tabular-nums; font-weight: 700; }
    .discount { color: #0F766E; }
    .meta-line { font-size: 11px; color: #6B7280; margin-top: 2px; }
    .total-box {
      margin-top: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      background: #F6F4EE;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .total-label { font-size: 13px; font-weight: 800; color: #14171A; }
    .total-val { font-size: 19px; font-weight: 800; font-variant-numeric: tabular-nums; color: ${accentColor}; }
    .remaining-row { color: #B45309; font-weight: 800; margin-top: 6px; }
    .payment-box {
      margin-top: 14px;
      background: #FEF3C7;
      border-radius: 10px;
      padding: 10px 12px;
    }
    .payment-box-title {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.8px;
      color: #B45309;
      margin-bottom: 4px;
    }
    .payment-box-body {
      font-size: 12.5px;
      font-weight: 600;
      color: #14171A;
      line-height: 1.5;
    }
    .footer {
      text-align: center;
      font-size: 12px;
      color: #6B7280;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <div class="accent-bar"></div>
  <div class="receipt">
    <div class="center">
      <h1 class="store-name">${escapeHtml(data.storeName || 'strukU')}</h1>
      ${data.storeAddress.trim() ? `<div class="store-meta">${escapeHtml(data.storeAddress.trim())}</div>` : ''}
      ${data.storeWhatsapp.trim() ? `<div class="store-meta">WA: ${escapeHtml(data.storeWhatsapp.trim())}</div>` : ''}
      <div class="badge">${badgeText}</div>
    </div>

    <div class="divider"></div>

    <div class="meta-row"><span class="meta-label">No. Struk</span><span class="meta-val">${escapeHtml(data.transactionNumber)}</span></div>
    <div class="meta-row"><span class="meta-label">Tanggal</span><span class="meta-val">${escapeHtml(data.dateTimeLabel)}</span></div>
    ${data.customerName?.trim() ? `<div class="meta-row"><span class="meta-label">Pelanggan</span><span class="meta-val">${escapeHtml(data.customerName.trim())}</span></div>` : ''}

    <div class="divider"></div>

    ${itemsHtml}

    <div class="divider"></div>

    ${discountSummaryHtml}
    <div class="total-box">
      <span class="total-label">${isTagihan ? 'TOTAL TAGIHAN' : 'TOTAL'}</span>
      <span class="total-val">${escapeHtml(formatRupiah(data.total))}</span>
    </div>

    ${paymentsHtml}
    ${data.changeAmount > 0 ? `<div class="row"><span class="muted">Kembalian</span><span class="num">${escapeHtml(formatRupiah(data.changeAmount))}</span></div>` : ''}
    ${data.remainingAmount > 0 ? `<div class="row remaining-row"><span>Sisa Tagihan</span><span class="num">${escapeHtml(formatRupiah(data.remainingAmount))}</span></div>` : ''}

    ${paymentInfoHtml}

    ${data.receiptFooter.trim() ? `<div class="divider"></div><div class="footer">${escapeHtml(data.receiptFooter.trim())}</div>` : ''}
  </div>
</body>
</html>`;
}
