import { calculateCart, mergeItems, summarizePayments } from '../cart';
import type { DiscountRule } from '../discount';

const TODAY = '2026-12-23';

const flashdisk = { productId: 'fd', name: 'Flashdisk 32GB', unitPrice: 10_000 };
const mouse = { productId: 'ms', name: 'Mouse USB', unitPrice: 45_000 };
const install = { productId: 'svc', name: 'Jasa Install Windows', unitPrice: 75_000 };

const rules: DiscountRule[] = [
  { id: 'fd-6', productId: 'fd', minQty: 6, type: 'percent', value: 10, active: true },
];

describe('mergeItems', () => {
  it('menggabungkan baris produk yang sama', () => {
    const merged = mergeItems([
      { ...flashdisk, qty: 4 },
      { ...mouse, qty: 1 },
      { ...flashdisk, qty: 2 },
    ]);
    expect(merged).toHaveLength(2);
    expect(merged.find((i) => i.productId === 'fd')?.qty).toBe(6);
  });

  it('tidak mengubah input asli', () => {
    const input = [
      { ...flashdisk, qty: 1 },
      { ...flashdisk, qty: 1 },
    ];
    mergeItems(input);
    expect(input[0]?.qty).toBe(1);
  });
});

describe('calculateCart', () => {
  it('menghitung keranjang campuran barang + jasa dengan diskon grosir', () => {
    const cart = calculateCart(
      [
        { ...flashdisk, qty: 6 },
        { ...mouse, qty: 1 },
        { ...install, qty: 1 },
      ],
      rules,
      TODAY,
    );
    expect(cart.subtotal).toBe(180_000);
    expect(cart.lineDiscount).toBe(6_000);
    expect(cart.total).toBe(174_000);
    expect(cart.lines.find((l) => l.productId === 'fd')?.discountRuleId).toBe('fd-6');
  });

  it('diskon grosir tetap berlaku jika produk dimasukkan terpisah', () => {
    const cart = calculateCart(
      [
        { ...flashdisk, qty: 3 },
        { ...flashdisk, qty: 3 },
      ],
      rules,
      TODAY,
    );
    expect(cart.total).toBe(54_000);
  });

  it('diskon manual dibatasi agar total tidak negatif', () => {
    const cart = calculateCart([{ ...mouse, qty: 1 }], [], TODAY, 100_000);
    expect(cart.manualDiscount).toBe(45_000);
    expect(cart.total).toBe(0);
  });

  it('menolak jumlah tidak valid', () => {
    expect(() => calculateCart([{ ...mouse, qty: 0 }], [], TODAY)).toThrow(RangeError);
    expect(() => calculateCart([{ ...mouse, qty: 1.5 }], [], TODAY)).toThrow(RangeError);
  });

  it('keranjang kosong bernilai nol', () => {
    expect(calculateCart([], rules, TODAY).total).toBe(0);
  });
});

describe('summarizePayments', () => {
  it('menghitung kembalian tunai', () => {
    expect(summarizePayments(54_000, [{ method: 'cash', amount: 100_000 }])).toEqual({
      paid: 100_000,
      remaining: 0,
      change: 46_000,
      isPaidOff: true,
    });
  });

  it('mendukung DP lalu pelunasan dengan metode berbeda', () => {
    const summary = summarizePayments(300_000, [
      { method: 'cash', amount: 100_000 },
      { method: 'transfer', amount: 200_000 },
    ]);
    expect(summary).toMatchObject({ remaining: 0, change: 0, isPaidOff: true });
  });

  it('menandai belum lunas jika baru DP', () => {
    expect(summarizePayments(300_000, [{ method: 'cash', amount: 100_000 }])).toMatchObject({
      remaining: 200_000,
      isPaidOff: false,
    });
  });

  it('menolak non-tunai yang melebihi tagihan', () => {
    expect(() => summarizePayments(50_000, [{ method: 'qris', amount: 60_000 }])).toThrow(
      RangeError,
    );
  });

  it('menolak nominal nol atau negatif', () => {
    expect(() => summarizePayments(50_000, [{ method: 'cash', amount: 0 }])).toThrow(RangeError);
  });
});
