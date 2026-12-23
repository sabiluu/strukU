import { filterProducts, validateProductInput, validateStockIn, type Product } from '../product';

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: 'p1',
    type: 'goods',
    name: 'SSD SATA 256GB',
    category: 'Storage',
    price: 350_000,
    stock: 5,
    requiresSerial: true,
    warrantyDuration: 12,
    warrantyUnit: 'months',
    softwareVersion: null,
    supportDurationMonths: null,
    isFavorite: false,
    isActive: true,
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
    ...overrides,
  };
}

describe('validateProductInput', () => {
  it('menerima produk barang, software, dan jasa yang valid', () => {
    expect(
      validateProductInput({
        type: 'goods',
        name: 'Mouse USB',
        category: 'Aksesori',
        price: 45_000,
        stock: 10,
        warrantyDuration: 30,
        warrantyUnit: 'days',
      }),
    ).toEqual([]);
    expect(
      validateProductInput({
        type: 'software',
        name: 'Kasir Desktop',
        category: 'Software',
        price: 500_000,
        softwareVersion: '2.1',
        supportDurationMonths: 12,
      }),
    ).toEqual([]);
    expect(
      validateProductInput({
        type: 'service',
        name: 'Install Windows',
        category: 'Jasa',
        price: 75_000,
      }),
    ).toEqual([]);
  });

  it('menolak input tidak valid', () => {
    const errors = validateProductInput({
      type: 'goods',
      name: '   ',
      category: '',
      price: -100,
      stock: -1,
      warrantyDuration: -5,
    });
    expect(errors.map((e) => e.field)).toEqual([
      'name',
      'category',
      'price',
      'stock',
      'warrantyDuration',
    ]);
  });

  it('menolak masa dukungan software negatif', () => {
    const errors = validateProductInput({
      type: 'software',
      name: 'App',
      category: 'Software',
      price: 100_000,
      supportDurationMonths: -1,
    });
    expect(errors.map((e) => e.field)).toEqual(['supportDurationMonths']);
  });
});

describe('validateStockIn', () => {
  it('hanya menerima bilangan bulat positif', () => {
    expect(validateStockIn(5)).toBeNull();
    expect(validateStockIn(0)).not.toBeNull();
    expect(validateStockIn(-2)).not.toBeNull();
    expect(validateStockIn(1.5)).not.toBeNull();
  });
});

describe('filterProducts', () => {
  const list: Product[] = [
    makeProduct({ id: '1', name: 'SSD 256GB', category: 'Storage', isFavorite: true }),
    makeProduct({ id: '2', type: 'software', name: 'POS Pro', category: 'Software', stock: null }),
    makeProduct({ id: '3', type: 'service', name: 'Install OS', category: 'Jasa', stock: null }),
    makeProduct({ id: '4', name: 'HDD Lama', category: 'Storage', isActive: false }),
  ];

  it('menyembunyikan produk arsip secara bawaan', () => {
    expect(filterProducts(list, {}).map((p) => p.id)).toEqual(['1', '2', '3']);
    expect(filterProducts(list, { includeArchived: true })).toHaveLength(4);
  });

  it('menyaring berdasarkan query nama dan kategori', () => {
    expect(filterProducts(list, { query: 'storage' }).map((p) => p.id)).toEqual(['1']);
    expect(filterProducts(list, { query: 'install' }).map((p) => p.id)).toEqual(['3']);
  });

  it('menyaring berdasarkan jenis dan favorit', () => {
    expect(filterProducts(list, { type: 'software' }).map((p) => p.id)).toEqual(['2']);
    expect(filterProducts(list, { favoritesOnly: true }).map((p) => p.id)).toEqual(['1']);
  });
});
