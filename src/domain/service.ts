import { assertRupiah, formatRupiah, type Rupiah } from './money';
import { getColumnsForWidth, type ReceiptPaperWidth } from './receipt';

/**
 * Logika bisnis order service (PRD F8):
 * Status: received → in_progress → ready → picked_up, atau cancelled sebelum picked_up.
 */

export type ServiceStatus = 'received' | 'in_progress' | 'ready' | 'picked_up' | 'cancelled';
export type DpDisposition = 'none' | 'applied' | 'refunded' | 'retained';

export const SERVICE_STATUS_LABELS: Record<ServiceStatus, string> = {
  received: 'Diterima',
  in_progress: 'Dikerjakan',
  ready: 'Selesai',
  picked_up: 'Diambil',
  cancelled: 'Dibatalkan',
};

const ALLOWED_TRANSITIONS: Record<ServiceStatus, readonly ServiceStatus[]> = {
  received: ['in_progress', 'ready', 'cancelled'],
  in_progress: ['ready', 'cancelled'],
  ready: ['picked_up', 'cancelled'],
  picked_up: [],
  cancelled: [],
};

export function canTransitionServiceStatus(from: ServiceStatus, to: ServiceStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export interface ServiceOrderInput {
  customerName: string;
  customerWhatsapp: string;
  deviceType: string;
  complaint: string;
  accessories: string;
  estimatedCost: Rupiah;
  dpAmount: Rupiah;
}

export function validateServiceOrderInput(input: ServiceOrderInput): string | null {
  if (!input.customerName.trim()) return 'Nama pelanggan wajib diisi.';
  if (!input.deviceType.trim()) return 'Jenis perangkat wajib diisi.';
  if (!input.complaint.trim()) return 'Keluhan wajib diisi.';
  if (!Number.isSafeInteger(input.estimatedCost) || input.estimatedCost < 0) {
    return 'Perkiraan biaya harus bilangan bulat rupiah ≥ Rp0.';
  }
  if (!Number.isSafeInteger(input.dpAmount) || input.dpAmount < 0) {
    return 'Nominal DP tidak boleh negatif.';
  }
  return null;
}

export interface ServiceSettlement {
  grossTotal: Rupiah;
  dpApplied: Rupiah;
  remainingToPay: Rupiah;
  refundDue: Rupiah;
}

/** Menghitung pelunasan saat barang diambil: (biaya jasa + sparepart) dikurangi DP (PRD F8.5). */
export function calculateServiceSettlement(
  serviceFee: Rupiah,
  partsTotal: Rupiah,
  dpAmount: Rupiah,
): ServiceSettlement {
  assertRupiah(serviceFee, 'serviceFee');
  assertRupiah(partsTotal, 'partsTotal');
  assertRupiah(dpAmount, 'dpAmount');
  if (serviceFee < 0 || partsTotal < 0 || dpAmount < 0) {
    throw new RangeError('Nominal service tidak boleh negatif.');
  }
  const grossTotal = serviceFee + partsTotal;
  const dpApplied = Math.min(dpAmount, grossTotal);
  const remainingToPay = Math.max(grossTotal - dpAmount, 0);
  const refundDue = Math.max(dpAmount - grossTotal, 0);
  return { grossTotal, dpApplied, remainingToPay, refundDue };
}

/** Mengubah nomor HP Indonesia (08xx) ke format internasional (628xx) untuk wa.me. */
export function normalizeIndonesianPhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

export function buildWhatsAppReadyUrl(params: {
  phone: string;
  storeName: string;
  serviceNumber: string;
  customerName: string;
  deviceType: string;
}): string {
  const normalized = normalizeIndonesianPhone(params.phone);
  const text = [
    `Halo ${params.customerName},`,
    `Service perangkat *${params.deviceType}* (No. ${params.serviceNumber}) di *${params.storeName || 'toko kami'}* sudah *SELESAI* dan siap diambil.`,
    'Silakan bawa tanda terima saat pengambilan. Terima kasih!',
  ].join('\n');
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export interface ServiceReceiptData {
  storeName: string;
  storeAddress: string;
  storeWhatsapp: string;
  serviceNumber: string;
  dateTimeLabel: string;
  customerName: string;
  customerWhatsapp: string;
  deviceType: string;
  complaint: string;
  accessories: string;
  estimatedCost: Rupiah;
  dpAmount: Rupiah;
}

/** Formatter tanda terima service 58/80 mm (PRD F8.2). */
export function formatServiceReceiptText(
  data: ServiceReceiptData,
  paperWidth: ReceiptPaperWidth = 58,
): string {
  const cols = getColumnsForWidth(paperWidth);
  const divider = '-'.repeat(cols);
  const center = (text: string) => {
    const t = text.trim();
    if (t.length >= cols) return t.slice(0, cols);
    return ' '.repeat(Math.floor((cols - t.length) / 2)) + t;
  };
  const pair = (left: string, right: string) => {
    const maxLeft = Math.max(1, cols - right.length - 1);
    const l = left.length > maxLeft ? left.slice(0, maxLeft) : left;
    return `${l}${' '.repeat(Math.max(1, cols - l.length - right.length))}${right}`;
  };

  const lines = [
    center(data.storeName || 'strukU'),
    ...(data.storeAddress.trim() ? [center(data.storeAddress)] : []),
    ...(data.storeWhatsapp.trim() ? [center(`WA: ${data.storeWhatsapp.trim()}`)] : []),
    divider,
    center('TANDA TERIMA SERVICE'),
    divider,
    `No  : ${data.serviceNumber}`,
    `Tgl : ${data.dateTimeLabel}`,
    `Plg : ${data.customerName}`.slice(0, cols),
    ...(data.customerWhatsapp.trim()
      ? [`WA  : ${data.customerWhatsapp.trim()}`.slice(0, cols)]
      : []),
    divider,
    `Unit: ${data.deviceType}`.slice(0, cols),
    `Klh : ${data.complaint}`.slice(0, cols),
    ...(data.accessories.trim() ? [`Klkp: ${data.accessories.trim()}`.slice(0, cols)] : []),
    divider,
    pair('Estimasi', formatRupiah(data.estimatedCost)),
    pair('DP', formatRupiah(data.dpAmount)),
    divider,
    center('Harap bawa tanda terima ini'),
    center('saat mengambil perangkat.'),
  ];

  return lines.join('\n');
}
