import { assertRupiah, percentOf, type Rupiah } from './money';

/**
 * Mesin diskon grosir. Lihat PRD bagian F5.
 *
 * - `percent`          : potongan persen dari subtotal baris.
 * - `amount_per_item`  : potongan rupiah tetap per item.
 * - `fixed_price`      : harga grosir per item.
 */
export type DiscountType = 'percent' | 'amount_per_item' | 'fixed_price';

export interface DiscountRule {
  id: string;
  productId: string;
  /** Minimal jumlah beli (inklusif). */
  minQty: number;
  type: DiscountType;
  value: number;
  /** Tanggal lokal `YYYY-MM-DD`, inklusif. Kosong = tanpa batas. */
  startDate?: string | null;
  endDate?: string | null;
  active: boolean;
}

export interface AppliedDiscount {
  ruleId: string;
  amount: Rupiah;
}

/** Potongan total untuk satu baris jika aturan tertentu diterapkan. */
export function discountAmount(rule: DiscountRule, unitPrice: Rupiah, qty: number): Rupiah {
  assertRupiah(unitPrice, 'unitPrice');
  const subtotal = unitPrice * qty;
  let amount: number;
  switch (rule.type) {
    case 'percent':
      amount = percentOf(subtotal, rule.value);
      break;
    case 'amount_per_item':
      amount = Math.min(rule.value, unitPrice) * qty;
      break;
    case 'fixed_price':
      amount = Math.max(unitPrice - rule.value, 0) * qty;
      break;
  }
  return Math.min(Math.max(amount, 0), subtotal);
}

function isWithinPeriod(rule: DiscountRule, today: string): boolean {
  if (rule.startDate && today < rule.startDate) return false;
  if (rule.endDate && today > rule.endDate) return false;
  return true;
}

/**
 * Memilih aturan yang berlaku untuk satu produk:
 * 1. Hanya aturan aktif, dalam periode, dan minimal beli terpenuhi.
 * 2. Pilih minimal beli tertinggi (tingkat tertinggi).
 * 3. Jika seri, pilih potongan terbesar (paling menguntungkan pembeli).
 * Aturan tidak pernah dijumlahkan.
 */
export function selectDiscount(
  rules: readonly DiscountRule[],
  productId: string,
  unitPrice: Rupiah,
  qty: number,
  today: string,
): AppliedDiscount | null {
  let best: { rule: DiscountRule; amount: Rupiah } | null = null;

  for (const rule of rules) {
    if (!rule.active || rule.productId !== productId) continue;
    if (qty < rule.minQty || !isWithinPeriod(rule, today)) continue;

    const amount = discountAmount(rule, unitPrice, qty);
    if (
      best === null ||
      rule.minQty > best.rule.minQty ||
      (rule.minQty === best.rule.minQty && amount > best.amount)
    ) {
      best = { rule, amount };
    }
  }

  return best && best.amount > 0 ? { ruleId: best.rule.id, amount: best.amount } : null;
}

export interface RuleValidationError {
  field: 'minQty' | 'value' | 'period';
  message: string;
}

/** Validasi aturan sebelum disimpan (pesan untuk ditampilkan ke owner). */
export function validateRule(
  rule: Pick<DiscountRule, 'minQty' | 'type' | 'value' | 'startDate' | 'endDate'>,
  unitPrice: Rupiah,
): RuleValidationError[] {
  const errors: RuleValidationError[] = [];

  if (!Number.isInteger(rule.minQty) || rule.minQty < 2) {
    errors.push({
      field: 'minQty',
      message: 'Minimal beli harus bilangan bulat, paling sedikit 2.',
    });
  }

  switch (rule.type) {
    case 'percent':
      if (!(rule.value > 0 && rule.value <= 100)) {
        errors.push({
          field: 'value',
          message: 'Persen diskon harus lebih dari 0 dan maksimal 100.',
        });
      }
      break;
    case 'amount_per_item':
      if (!Number.isInteger(rule.value) || rule.value <= 0 || rule.value >= unitPrice) {
        errors.push({
          field: 'value',
          message: 'Potongan harus lebih dari Rp0 dan di bawah harga normal.',
        });
      }
      break;
    case 'fixed_price':
      if (!Number.isInteger(rule.value) || rule.value < 0 || rule.value >= unitPrice) {
        errors.push({ field: 'value', message: 'Harga grosir harus di bawah harga normal.' });
      }
      break;
  }

  if (rule.startDate && rule.endDate && rule.startDate > rule.endDate) {
    errors.push({ field: 'period', message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' });
  }

  return errors;
}
