import { formatRupiah } from './money';
import { PAYMENT_METHOD_LABELS, type ReceiptData } from './receipt';

/**
 * Generator HTML untuk Struk Digital PDF (gaya Alfagift / Indomaret / Alfamart).
 * Dipakai dengan `expo-print` (`Print.printToFileAsync`) untuk menghasilkan PDF
 * yang bisa langsung dikirim ke customer via WhatsApp.
 */

export interface PdfReceiptData extends ReceiptData {
  /** Status pembayaran: 'paid' (Lunas) atau 'unpaid' / 'partial' (Tagihan). */
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  /** Info rekening / pembayaran toko untuk ditampilkan saat status Tagihan (opsional). */
  paymentInfo?: string | null;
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
  const badgeText = data.isVoided
    ? 'TRANSAKSI DIBATALKAN'
    : isTagihan
      ? 'TAGIHAN · BELUM LUNAS'
      : 'STRUK LUNAS';
  const badgeBg = data.isVoided ? '#FEE2E2' : isTagihan ? '#FEF3C7' : '#E6F4F1';
  const badgeColor = data.isVoided ? '#B91C1C' : isTagihan ? '#B45309' : '#0F766E';

  const itemsHtml = data.items
    .map((item) => {
      const lineTotal = item.unitPrice * item.qty;
      const discountRow =
        item.discount > 0
          ? `<div class="sub-row discount"><span>Diskon grosir</span><span>-${escapeHtml(formatRupiah(item.discount))}</span></div>`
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
            <span>${item.qty} × ${escapeHtml(formatRupiah(item.unitPrice))}</span>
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
        <div class="row"><span>Subtotal</span><span class="num">${escapeHtml(formatRupiah(data.subtotal))}</span></div>
        ${data.lineDiscount > 0 ? `<div class="row discount"><span>Diskon grosir</span><span class="num">-${escapeHtml(formatRupiah(data.lineDiscount))}</span></div>` : ''}
        ${data.manualDiscount > 0 ? `<div class="row discount"><span>Diskon manual</span><span class="num">-${escapeHtml(formatRupiah(data.manualDiscount))}</span></div>` : ''}
      `
      : '';

  const paymentsHtml = data.payments
    .map(
      (p) =>
        `<div class="row"><span>${escapeHtml(PAYMENT_METHOD_LABELS[p.method])}</span><span class="num">${escapeHtml(formatRupiah(p.amount))}</span></div>`,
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
    @page { size: 80mm auto; margin: 8mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      background: #FAF8F4;
      color: #14171A;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    .receipt {
      max-width: 340px;
      margin: 0 auto;
      background: #FFFFFF;
      border: 1px solid #E5E0D5;
      border-radius: 14px;
      padding: 20px 18px;
    }
    .center { text-align: center; }
    .store-name {
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.3px;
      margin: 0;
    }
    .store-meta {
      font-size: 12px;
      color: #4B5563;
      margin-top: 4px;
      line-height: 1.4;
    }
    .badge {
      display: inline-block;
      margin-top: 12px;
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.7px;
      background: ${badgeBg};
      color: ${badgeColor};
    }
    .divider {
      border-top: 1px dashed #CFC7B8;
      margin: 14px 0;
    }
    .meta-table { font-size: 12px; color: #4B5563; line-height: 1.6; }
    .meta-table strong { color: #14171A; }
    .item { margin-bottom: 10px; }
    .item:last-child { margin-bottom: 0; }
    .item-name { font-size: 13px; font-weight: 700; color: #14171A; }
    .sub-row, .row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 12px;
      margin-top: 2px;
    }
    .row { font-size: 13px; margin-top: 4px; }
    .num { font-variant-numeric: tabular-nums; font-weight: 600; }
    .discount { color: #0F766E; }
    .meta-line { font-size: 11px; color: #6B7280; margin-top: 2px; }
    .total-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 16px;
      font-weight: 800;
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid #E5E0D5;
    }
    .remaining-row { color: #B45309; font-weight: 800; }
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
      font-size: 12px;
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
  <div class="receipt">
    <div class="center">
      <h1 class="store-name">${escapeHtml(data.storeName || 'strukU')}</h1>
      ${data.storeAddress.trim() ? `<div class="store-meta">${escapeHtml(data.storeAddress.trim())}</div>` : ''}
      ${data.storeWhatsapp.trim() ? `<div class="store-meta">WA: ${escapeHtml(data.storeWhatsapp.trim())}</div>` : ''}
      <div class="badge">${badgeText}</div>
    </div>

    <div class="divider"></div>

    <div class="meta-table">
      <div>No: <strong>${escapeHtml(data.transactionNumber)}</strong></div>
      <div>Tanggal: ${escapeHtml(data.dateTimeLabel)}</div>
      ${data.customerName?.trim() ? `<div>Pelanggan: <strong>${escapeHtml(data.customerName.trim())}</strong></div>` : ''}
    </div>

    <div class="divider"></div>

    ${itemsHtml}

    <div class="divider"></div>

    ${discountSummaryHtml}
    <div class="total-row">
      <span>${isTagihan ? 'TOTAL TAGIHAN' : 'TOTAL'}</span>
      <span class="num">${escapeHtml(formatRupiah(data.total))}</span>
    </div>

    ${paymentsHtml}
    ${data.changeAmount > 0 ? `<div class="row"><span>Kembalian</span><span class="num">${escapeHtml(formatRupiah(data.changeAmount))}</span></div>` : ''}
    ${data.remainingAmount > 0 ? `<div class="row remaining-row"><span>Sisa Tagihan</span><span class="num">${escapeHtml(formatRupiah(data.remainingAmount))}</span></div>` : ''}

    ${paymentInfoHtml}

    ${data.receiptFooter.trim() ? `<div class="divider"></div><div class="footer">${escapeHtml(data.receiptFooter.trim())}</div>` : ''}
  </div>
</body>
</html>`;
}
