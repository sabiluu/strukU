import { selectDiscount, type DiscountRule } from './discount';
import { assertRupiah, type Rupiah } from './money';

/**
 * Perhitungan keranjang kasir. Fungsi murni: input sama → output sama,
 * sehingga mudah diuji dan aman dipakai ulang di UI maupun saat menyimpan.
 */

export interface CartItemInput {
  productId: string;
  name: string;
  unitPrice: Rupiah;
  qty: number;
}

export interface CartLine extends CartItemInput {
  subtotal: Rupiah;
  discount: Rupiah;
  discountRuleId: string | null;
  total: Rupiah;
}

export interface CartSummary {
  lines: CartLine[];
  subtotal: Rupiah;
  lineDiscount: Rupiah;
  manualDiscount: Rupiah;
  total: Rupiah;
}

/** Menggabungkan baris dengan produk yang sama (PRD F5 aturan 4). */
export function mergeItems(items: readonly CartItemInput[]): CartItemInput[] {
  const merged = new Map<string, CartItemInput>();
  for (const item of items) {
    const existing = merged.get(item.productId);
    if (existing) {
      existing.qty += item.qty;
    } else {
      merged.set(item.productId, { ...item });
    }
  }
  return [...merged.values()];
}

export function calculateCart(
  items: readonly CartItemInput[],
  rules: readonly DiscountRule[],
  today: string,
  manualDiscount: Rupiah = 0,
): CartSummary {
  assertRupiah(manualDiscount, 'manualDiscount');

  const lines = mergeItems(items).map((item): CartLine => {
    assertRupiah(item.unitPrice, 'unitPrice');
    if (!Number.isInteger(item.qty) || item.qty <= 0) {
      throw new RangeError(`Jumlah tidak valid untuk ${item.name}: ${item.qty}`);
    }
    const subtotal = item.unitPrice * item.qty;
    const applied = selectDiscount(rules, item.productId, item.unitPrice, item.qty, today);
    const discount = applied?.amount ?? 0;
    return {
      ...item,
      subtotal,
      discount,
      discountRuleId: applied?.ruleId ?? null,
      total: subtotal - discount,
    };
  });

  const subtotal = lines.reduce((sum, l) => sum + l.subtotal, 0);
  const lineDiscount = lines.reduce((sum, l) => sum + l.discount, 0);
  const afterLines = subtotal - lineDiscount;
  const cappedManual = Math.min(Math.max(manualDiscount, 0), afterLines);

  return {
    lines,
    subtotal,
    lineDiscount,
    manualDiscount: cappedManual,
    total: afterLines - cappedManual,
  };
}

export type PaymentMethod = 'cash' | 'transfer' | 'qris';

export interface Payment {
  method: PaymentMethod;
  amount: Rupiah;
}

export interface PaymentSummary {
  paid: Rupiah;
  /** Sisa tagihan (0 jika lunas). */
  remaining: Rupiah;
  /** Kembalian, hanya dari kelebihan pembayaran tunai. */
  change: Rupiah;
  isPaidOff: boolean;
}

/**
 * Ringkasan pembayaran (PRD F4). Kelebihan bayar hanya boleh berasal dari tunai;
 * transfer/QRIS yang melebihi tagihan dianggap salah input.
 */
export function summarizePayments(total: Rupiah, payments: readonly Payment[]): PaymentSummary {
  assertRupiah(total, 'total');
  let paid = 0;
  let nonCash = 0;
  for (const p of payments) {
    assertRupiah(p.amount, 'payment');
    if (p.amount <= 0) throw new RangeError('Nominal pembayaran harus lebih dari 0.');
    paid += p.amount;
    if (p.method !== 'cash') nonCash += p.amount;
  }
  if (nonCash > total) {
    throw new RangeError('Pembayaran non-tunai melebihi total tagihan.');
  }
  const remaining = Math.max(total - paid, 0);
  return { paid, remaining, change: Math.max(paid - total, 0), isPaidOff: remaining === 0 };
}
