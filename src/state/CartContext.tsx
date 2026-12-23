import { createContext, useCallback, useContext, useState, type PropsWithChildren } from 'react';

import type { Product } from '@/domain';

export interface CartEntry {
  product: Product;
  qty: number;
  serialNumbers: string[];
}

export type AddResult = { ok: true } | { ok: false; available: number };

interface CartContextValue {
  entries: CartEntry[];
  addProduct: (product: Product) => AddResult;
  setQuantity: (productId: string, qty: number) => AddResult;
  setSerialNumber: (productId: string, unitIndex: number, value: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function resizeSerials(current: string[], qty: number): string[] {
  const next = current.slice(0, qty);
  while (next.length < qty) next.push('');
  return next;
}

export function CartProvider({ children }: PropsWithChildren) {
  const [entries, setEntries] = useState<CartEntry[]>([]);

  const addProduct = useCallback(
    (product: Product): AddResult => {
      const existing = entries.find((e) => e.product.id === product.id);
      const nextQty = (existing?.qty ?? 0) + 1;
      if (product.type === 'goods') {
        const available = product.stock ?? 0;
        if (nextQty > available) {
          return { ok: false, available };
        }
      }
      setEntries((prev) => {
        const idx = prev.findIndex((e) => e.product.id === product.id);
        if (idx === -1) {
          return [...prev, { product, qty: 1, serialNumbers: product.requiresSerial ? [''] : [] }];
        }
        return prev.map((e, i) =>
          i === idx
            ? {
                product,
                qty: e.qty + 1,
                serialNumbers: product.requiresSerial
                  ? resizeSerials(e.serialNumbers, e.qty + 1)
                  : [],
              }
            : e,
        );
      });
      return { ok: true };
    },
    [entries],
  );

  const setQuantity = useCallback(
    (productId: string, qty: number): AddResult => {
      if (qty <= 0) {
        setEntries((prev) => prev.filter((e) => e.product.id !== productId));
        return { ok: true };
      }
      const existing = entries.find((e) => e.product.id === productId);
      if (existing && existing.product.type === 'goods') {
        const available = existing.product.stock ?? 0;
        if (qty > available) {
          return { ok: false, available };
        }
      }
      setEntries((prev) =>
        prev.map((e) =>
          e.product.id === productId
            ? {
                ...e,
                qty,
                serialNumbers: e.product.requiresSerial ? resizeSerials(e.serialNumbers, qty) : [],
              }
            : e,
        ),
      );
      return { ok: true };
    },
    [entries],
  );

  const setSerialNumber = useCallback((productId: string, unitIndex: number, value: string) => {
    setEntries((prev) =>
      prev.map((e) => {
        if (e.product.id !== productId) return e;
        const nextSerials = resizeSerials(e.serialNumbers, e.qty);
        nextSerials[unitIndex] = value;
        return { ...e, serialNumbers: nextSerials };
      }),
    );
  }, []);

  const clearCart = useCallback(() => {
    setEntries([]);
  }, []);

  return (
    <CartContext.Provider value={{ entries, addProduct, setQuantity, setSerialNumber, clearCart }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart harus dipanggil di dalam CartProvider.');
  }
  return ctx;
}
