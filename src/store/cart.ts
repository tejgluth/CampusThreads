"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { MoneyV2, SelectedOption, ShopifyImage } from "@/lib/shopifyTypes";

export type CartLine = {
  lineId: string; // stable id for UI operations (we use variantId)
  productId: string;
  productHandle: string;
  productTitle: string;
  variantId: string;
  variantTitle: string;
  selectedOptions: SelectedOption[];
  price: MoneyV2;
  image?: ShopifyImage | null;
  quantity: number;
};

export type CartTotals = {
  currencyCode: string;
  subtotal: MoneyV2;
  itemCount: number;
};

function clampQty(qty: number) {
  if (!Number.isFinite(qty)) return 1;
  return Math.max(1, Math.min(99, Math.floor(qty)));
}

function money(amount: string, currencyCode: string): MoneyV2 {
  return { amount, currencyCode };
}

function addAmounts(a: string, b: string) {
  const aa = Number(a);
  const bb = Number(b);
  if (!Number.isFinite(aa) || !Number.isFinite(bb)) return a;
  return (aa + bb).toFixed(2);
}

function mulAmount(amount: string, qty: number) {
  const a = Number(amount);
  if (!Number.isFinite(a)) return amount;
  return (a * qty).toFixed(2);
}

type Snapshot = Omit<CartLine, "lineId" | "quantity">;

type CartState = {
  lines: CartLine[];
  addItem: (productId: string, variantId: string, qty: number, snapshot?: Snapshot) => void;
  removeItem: (lineId: string) => void;
  updateQty: (lineId: string, qty: number) => void;
  clearCart: () => void;
  getItemCount: () => number;
  getTotals: () => CartTotals;
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => {
      let lastLinesRef: CartLine[] | null = null;
      let lastTotals: CartTotals | null = null;

      function computeTotals(lines: CartLine[]): CartTotals {
        const currencyCode = lines[0]?.price.currencyCode ?? "USD";
        let subtotal = "0.00";
        let itemCount = 0;

        for (const l of lines) {
          itemCount += l.quantity;
          if (l.price.currencyCode !== currencyCode) continue;
          subtotal = addAmounts(subtotal, mulAmount(l.price.amount, l.quantity));
        }

        return {
          currencyCode,
          subtotal: money(subtotal, currencyCode),
          itemCount,
        };
      }

      return {
        lines: [],
        addItem: (productId, variantId, qty, snapshot) => {
          const quantity = clampQty(qty);
          const lineId = variantId;

          set((state) => {
            const existing = state.lines.find((l) => l.lineId === lineId);
            if (existing) {
              return {
                lines: state.lines.map((l) =>
                  l.lineId === lineId ? { ...l, quantity: clampQty(l.quantity + quantity) } : l,
                ),
              };
            }

            if (!snapshot) {
              // If the caller didn't provide snapshot info, store a minimal placeholder.
              return {
                lines: [
                  ...state.lines,
                  {
                    lineId,
                    productId,
                    productHandle: "unknown",
                    productTitle: "Item",
                    variantId,
                    variantTitle: "Variant",
                    selectedOptions: [],
                    price: money("0.00", "USD"),
                    image: null,
                    quantity,
                  },
                ],
              };
            }

            return {
              lines: [
                ...state.lines,
                {
                  lineId,
                  quantity,
                  ...snapshot,
                },
              ],
            };
          });
        },
        removeItem: (lineId) =>
          set((state) => ({ lines: state.lines.filter((l) => l.lineId !== lineId) })),
        updateQty: (lineId, qty) => {
          const quantity = clampQty(qty);
          set((state) => ({
            lines: state.lines.map((l) => (l.lineId === lineId ? { ...l, quantity } : l)),
          }));
        },
        clearCart: () => set({ lines: [] }),
        getItemCount: () => get().getTotals().itemCount,
        getTotals: () => {
          const lines = get().lines;
          if (lines === lastLinesRef && lastTotals) return lastTotals;
          lastLinesRef = lines;
          lastTotals = computeTotals(lines);
          return lastTotals;
        },
      };
    },
    {
      name: "campusthreads.cart.v1",
      version: 1,
      partialize: (s) => ({ lines: s.lines }),
    },
  ),
);
