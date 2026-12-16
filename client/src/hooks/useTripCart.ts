import { useCallback, useEffect, useState } from 'react';
import type { CatalogItem } from '../types';

export interface CartItem {
  key: string;
  catalogItemId: number | null;
  title: string;
  foreignPrice: number;
  estWeightKg: number;
  quantity: number;
  maxStock?: number;
  notes?: string;
  isCustom: boolean;
}

function storageKey(tripId: number) {
  return `jastipgo_cart_trip_${tripId}`;
}

function readStoredCart(tripId: number): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey(tripId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useTripCart(tripId: number) {
  const [items, setItems] = useState<CartItem[]>(() => readStoredCart(tripId));

  useEffect(() => {
    setItems(readStoredCart(tripId));
  }, [tripId]);

  const persist = useCallback(
    (next: CartItem[]) => {
      setItems(next);
      if (typeof window !== 'undefined') {
        try {
          if (next.length === 0) {
            window.localStorage.removeItem(storageKey(tripId));
          } else {
            window.localStorage.setItem(storageKey(tripId), JSON.stringify(next));
          }
        } catch {
          // ignore storage quota errors
        }
      }
    },
    [tripId],
  );

  const addCatalogItem = useCallback(
    (item: CatalogItem) => {
      if (item.stockQty <= 0) return;
      const key = `cat-${item.id}`;
      const existing = items.find((c) => c.key === key);
      if (existing) {
        const nextQty = Math.min(item.stockQty, existing.quantity + 1);
        persist(items.map((c) => (c.key === key ? { ...c, quantity: nextQty } : c)));
      } else {
        persist([
          ...items,
          {
            key,
            catalogItemId: item.id,
            title: item.title,
            foreignPrice: item.foreignPrice,
            estWeightKg: item.estWeightKg,
            quantity: 1,
            maxStock: item.stockQty,
            isCustom: false,
          },
        ]);
      }
    },
    [items, persist],
  );

  const addCustomItem = useCallback(
    (payload: { title: string; foreignPrice: number; estWeightKg: number; notes?: string }) => {
      const key = `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      persist([
        ...items,
        {
          key,
          catalogItemId: null,
          title: payload.title.trim(),
          foreignPrice: Math.max(1, payload.foreignPrice),
          estWeightKg: Math.max(0.1, payload.estWeightKg),
          quantity: 1,
          notes: payload.notes?.trim() || '',
          isCustom: true,
        },
      ]);
    },
    [items, persist],
  );

  const updateQty = useCallback(
    (key: string, delta: number) => {
      const next = items
        .map((c) => {
          if (c.key !== key) return c;
          const rawQty = c.quantity + delta;
          const clamped = c.maxStock ? Math.min(c.maxStock, rawQty) : rawQty;
          return { ...c, quantity: clamped };
        })
        .filter((c) => c.quantity > 0);
      persist(next);
    },
    [items, persist],
  );

  const clearCart = useCallback(() => {
    persist([]);
  }, [persist]);

  const totalQty = items.reduce((s, i) => s + i.quantity, 0);
  const totalWeightKg = Number(
    items.reduce((s, i) => s + i.estWeightKg * i.quantity, 0).toFixed(2),
  );

  return {
    items,
    totalQty,
    totalWeightKg,
    addCatalogItem,
    addCustomItem,
    updateQty,
    clearCart,
  };
}
