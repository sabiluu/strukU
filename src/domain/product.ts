import type { Rupiah } from './money';

/**
 * Model dan validasi produk & stok (PRD F2).
 */

export type ProductType = 'goods' | 'software' | 'service';
export type WarrantyUnit = 'days' | 'months';

export interface Product {
  id: string;
  type: ProductType;
  name: string;
  category: string;
  price: Rupiah;
  /** Stok hanya berlaku untuk barang (`goods`). */
  stock: number | null;
  requiresSerial: boolean;
  warrantyDuration: number;
  warrantyUnit: WarrantyUnit;
  /** Khusus software. */
  softwareVersion: string | null;
  supportDurationMonths: number | null;
  isFavorite: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInput {
  type: ProductType;
  name: string;
  category: string;
  price: Rupiah;
  stock?: number | null;
  requiresSerial?: boolean;
  warrantyDuration?: number;
  warrantyUnit?: WarrantyUnit;
  softwareVersion?: string | null;
  supportDurationMonths?: number | null;
  isFavorite?: boolean;
}

export interface StockMovement {
  id: string;
  productId: string;
  quantityDelta: number;
  reason: 'stock_in' | 'sale' | 'void_restore' | 'adjustment';
  note: string;
  occurredAt: string;
}

export interface ProductValidationError {
  field: 'name' | 'category' | 'price' | 'stock' | 'warrantyDuration' | 'supportDurationMonths';
  message: string;
}

export function validateProductInput(input: ProductInput): ProductValidationError[] {
  const errors: ProductValidationError[] = [];

  if (!input.name.trim()) {
    errors.push({ field: 'name', message: 'Nama produk wajib diisi.' });
  }
  if (!input.category.trim()) {
    errors.push({ field: 'category', message: 'Kategori wajib diisi.' });
  }
  if (!Number.isSafeInteger(input.price) || input.price < 0) {
    errors.push({ field: 'price', message: 'Harga harus bilangan bulat rupiah ≥ Rp0.' });
  }

  if (input.type === 'goods') {
    const stock = input.stock ?? 0;
    if (!Number.isInteger(stock) || stock < 0) {
      errors.push({ field: 'stock', message: 'Stok awal harus bilangan bulat ≥ 0.' });
    }
    const warranty = input.warrantyDuration ?? 0;
    if (!Number.isInteger(warranty) || warranty < 0) {
      errors.push({ field: 'warrantyDuration', message: 'Lama garansi tidak boleh negatif.' });
    }
  }

  if (input.type === 'software' && input.supportDurationMonths != null) {
    if (!Number.isInteger(input.supportDurationMonths) || input.supportDurationMonths < 0) {
      errors.push({
        field: 'supportDurationMonths',
        message: 'Masa dukungan harus bilangan bulat ≥ 0 bulan.',
      });
    }
  }

  return errors;
}

export function validateStockIn(quantity: number): string | null {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return 'Jumlah stok masuk harus bilangan bulat lebih dari 0.';
  }
  return null;
}

export interface ProductFilter {
  query?: string;
  type?: ProductType | 'all';
  favoritesOnly?: boolean;
  includeArchived?: boolean;
}

/** Pencarian instan berdasarkan nama atau kategori (PRD F2.4). */
export function filterProducts(products: readonly Product[], filter: ProductFilter): Product[] {
  const needle = filter.query?.trim().toLowerCase() ?? '';
  return products.filter((p) => {
    if (!filter.includeArchived && !p.isActive) return false;
    if (filter.type && filter.type !== 'all' && p.type !== filter.type) return false;
    if (filter.favoritesOnly && !p.isFavorite) return false;
    if (!needle) return true;
    return p.name.toLowerCase().includes(needle) || p.category.toLowerCase().includes(needle);
  });
}

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  goods: 'Barang',
  software: 'Software',
  service: 'Jasa',
};
