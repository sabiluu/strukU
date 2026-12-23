import { formatRupiah, type Rupiah } from './money';
import type { Payment, PaymentMethod } from './cart';

/**
 * Formatter struk teks monospasi untuk printer thermal ESC/POS (PRD F9.2 & F9.4).
 * - 58 mm = 32 karakter per baris
 * - 80 mm = 48 karakter per baris
 */

export type ReceiptPaperWidth = 58 | 80;

export interface ReceiptItemData {
  name: string;
  qty: number;
  unitPrice: Rupiah;
  discount: Rupiah;
  total: Rupiah;
  serialNumbers: string[];
  warrantyExpiresAt: string | null;
}

export interface ReceiptData {
  storeName: string;
  storeAddress: string;
  storeWhatsapp: string;
  receiptFooter: string;
  transactionNumber: string;
  dateTimeLabel: string;
  customerName?: string | null;
  items: ReceiptItemData[];
  subtotal: Rupiah;
  lineDiscount: Rupiah;
  manualDiscount: Rupiah;
  total: Rupiah;
  payments: Payment[];
  paidAmount: Rupiah;
  changeAmount: Rupiah;
  remainingAmount: Rupiah;
  isVoided?: boolean;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Tunai',
  transfer: 'Transfer',
  qris: 'QRIS',
};

export function getColumnsForWidth(paperWidth: ReceiptPaperWidth): number {
  return paperWidth === 80 ? 48 : 32;
}

function centerText(text: string, cols: number): string {
  const trimmed = text.trim();
  if (trimmed.length >= cols) return trimmed.slice(0, cols);
  const pad = Math.floor((cols - trimmed.length) / 2);
  return ' '.repeat(pad) + trimmed;
}

function twoColumns(left: string, right: string, cols: number): string {
  const maxLeft = Math.max(1, cols - right.length - 1);
  const trimmedLeft = left.length > maxLeft ? left.slice(0, maxLeft) : left;
  const gap = Math.max(1, cols - trimmedLeft.length - right.length);
  return `${trimmedLeft}${' '.repeat(gap)}${right}`;
}

function wrapText(text: string, cols: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word.slice(0, cols);
    } else if (current.length + 1 + word.length <= cols) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word.slice(0, cols);
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function formatReceiptText(data: ReceiptData, paperWidth: ReceiptPaperWidth = 58): string {
  const cols = getColumnsForWidth(paperWidth);
  const divider = '-'.repeat(cols);
  const lines: string[] = [];

  if (data.isVoided) {
    lines.push(centerText('*** TRANSAKSI DIBATALKAN ***', cols));
    lines.push(divider);
  }

  lines.push(centerText(data.storeName || 'strukU', cols));
  if (data.storeAddress.trim()) {
    for (const l of wrapText(data.storeAddress, cols)) {
      lines.push(centerText(l, cols));
    }
  }
  if (data.storeWhatsapp.trim()) {
    lines.push(centerText(`WA: ${data.storeWhatsapp.trim()}`, cols));
  }

  lines.push(divider);
  lines.push(`No : ${data.transactionNumber}`);
  lines.push(`Tgl: ${data.dateTimeLabel}`);
  if (data.customerName?.trim()) {
    lines.push(`Plg: ${data.customerName.trim().slice(0, cols - 5)}`);
  }
  lines.push(divider);

  for (const item of data.items) {
    for (const l of wrapText(item.name, cols)) {
      lines.push(l);
    }
    const qtyPrice = `  ${item.qty} x ${formatRupiah(item.unitPrice)}`;
    lines.push(twoColumns(qtyPrice, formatRupiah(item.unitPrice * item.qty), cols));

    if (item.discount > 0) {
      lines.push(twoColumns('  Diskon grosir', `-${formatRupiah(item.discount)}`, cols));
    }
    for (const sn of item.serialNumbers) {
      lines.push(`  SN: ${sn}`.slice(0, cols));
    }
    if (item.warrantyExpiresAt) {
      lines.push(`  Garansi s/d ${item.warrantyExpiresAt}`.slice(0, cols));
    }
  }

  lines.push(divider);
  const totalDiscount = data.lineDiscount + data.manualDiscount;
  if (totalDiscount > 0) {
    lines.push(twoColumns('Subtotal', formatRupiah(data.subtotal), cols));
    if (data.lineDiscount > 0) {
      lines.push(twoColumns('Diskon grosir', `-${formatRupiah(data.lineDiscount)}`, cols));
    }
    if (data.manualDiscount > 0) {
      lines.push(twoColumns('Diskon manual', `-${formatRupiah(data.manualDiscount)}`, cols));
    }
  }

  lines.push(twoColumns('TOTAL', formatRupiah(data.total), cols));

  for (const p of data.payments) {
    lines.push(twoColumns(PAYMENT_METHOD_LABELS[p.method], formatRupiah(p.amount), cols));
  }
  if (data.changeAmount > 0) {
    lines.push(twoColumns('Kembalian', formatRupiah(data.changeAmount), cols));
  }
  if (data.remainingAmount > 0) {
    lines.push(twoColumns('Sisa tagihan', formatRupiah(data.remainingAmount), cols));
  }

  if (data.receiptFooter.trim()) {
    lines.push(divider);
    for (const l of wrapText(data.receiptFooter, cols)) {
      lines.push(centerText(l, cols));
    }
  }

  return lines.join('\n');
}
