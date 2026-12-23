import { discountAmount, selectDiscount, validateRule, type DiscountRule } from '../discount';

const TODAY = '2026-12-23';

function rule(overrides: Partial<DiscountRule>): DiscountRule {
  return {
    id: 'r1',
    productId: 'p1',
    minQty: 6,
    type: 'percent',
    value: 10,
    active: true,
    ...overrides,
  };
}

describe('selectDiscount — contoh dari PRD F5', () => {
  it.each`
    case                                 | unitPrice | rules                                                    | qty   | expectedTotal
    ${'di bawah minimal'}                | ${10_000} | ${[rule({})]}                                            | ${5}  | ${50_000}
    ${'tepat minimal (inklusif)'}        | ${10_000} | ${[rule({})]}                                            | ${6}  | ${54_000}
    ${'tingkat tertinggi dipakai'}       | ${10_000} | ${[rule({}), rule({ id: 'r2', minQty: 12, value: 15 })]} | ${12} | ${102_000}
    ${'tingkat bawah saat qty tanggung'} | ${10_000} | ${[rule({}), rule({ id: 'r2', minQty: 12, value: 15 })]} | ${11} | ${99_000}
    ${'potongan rupiah per item'}        | ${10_000} | ${[rule({ type: 'amount_per_item', value: 1_500 })]}     | ${6}  | ${51_000}
    ${'harga grosir per item'}           | ${10_000} | ${[rule({ type: 'fixed_price', value: 8_500 })]}         | ${6}  | ${51_000}
    ${'pembulatan setengah ke atas'}     | ${9_999}  | ${[rule({ minQty: 3 })]}                                 | ${3}  | ${26_997}
  `('$case', ({ unitPrice, rules, qty, expectedTotal }) => {
    const applied = selectDiscount(rules, 'p1', unitPrice, qty, TODAY);
    expect(unitPrice * qty - (applied?.amount ?? 0)).toBe(expectedTotal);
  });
});

describe('selectDiscount — penyaringan aturan', () => {
  it('mengabaikan aturan nonaktif', () => {
    expect(selectDiscount([rule({ active: false })], 'p1', 10_000, 6, TODAY)).toBeNull();
  });

  it('mengabaikan aturan produk lain', () => {
    expect(selectDiscount([rule({ productId: 'p2' })], 'p1', 10_000, 6, TODAY)).toBeNull();
  });

  it('menghormati periode tanggal secara inklusif', () => {
    const r = rule({ startDate: '2026-12-23', endDate: '2026-12-23' });
    expect(selectDiscount([r], 'p1', 10_000, 6, TODAY)).not.toBeNull();
    expect(selectDiscount([r], 'p1', 10_000, 6, '2026-12-22')).toBeNull();
    expect(selectDiscount([r], 'p1', 10_000, 6, '2026-12-24')).toBeNull();
  });

  it('jika minimal beli sama, pilih yang paling menguntungkan pembeli', () => {
    const rules = [rule({ id: 'kecil', value: 5 }), rule({ id: 'besar', value: 12 })];
    expect(selectDiscount(rules, 'p1', 10_000, 6, TODAY)?.ruleId).toBe('besar');
  });

  it('tidak pernah menjumlahkan beberapa aturan', () => {
    const rules = [rule({ minQty: 2, value: 10 }), rule({ id: 'r2', minQty: 3, value: 10 })];
    expect(selectDiscount(rules, 'p1', 10_000, 3, TODAY)?.amount).toBe(3_000);
  });
});

describe('discountAmount', () => {
  it('tidak pernah melebihi subtotal', () => {
    expect(discountAmount(rule({ type: 'amount_per_item', value: 20_000 }), 10_000, 2)).toBe(
      20_000,
    );
    expect(discountAmount(rule({ value: 150 }), 10_000, 2)).toBe(20_000);
  });

  it('menolak harga bukan bilangan bulat', () => {
    expect(() => discountAmount(rule({}), 10_000.5, 1)).toThrow(RangeError);
  });
});

describe('validateRule', () => {
  const base = { minQty: 6, type: 'percent' as const, value: 10 };

  it('menerima aturan valid', () => {
    expect(validateRule(base, 10_000)).toEqual([]);
  });

  it.each`
    case                       | input                                                          | field
    ${'minimal beli < 2'}      | ${{ ...base, minQty: 1 }}                                      | ${'minQty'}
    ${'minimal beli desimal'}  | ${{ ...base, minQty: 2.5 }}                                    | ${'minQty'}
    ${'persen 0'}              | ${{ ...base, value: 0 }}                                       | ${'value'}
    ${'persen > 100'}          | ${{ ...base, value: 101 }}                                     | ${'value'}
    ${'potongan >= harga'}     | ${{ ...base, type: 'amount_per_item', value: 10_000 }}         | ${'value'}
    ${'harga grosir >= harga'} | ${{ ...base, type: 'fixed_price', value: 10_000 }}             | ${'value'}
    ${'periode terbalik'}      | ${{ ...base, startDate: '2026-12-31', endDate: '2026-12-01' }} | ${'period'}
  `('menolak $case', ({ input, field }) => {
    expect(validateRule(input, 10_000).map((e) => e.field)).toContain(field);
  });
});
