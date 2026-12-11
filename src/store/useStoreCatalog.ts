// src/store/useStoreCatalog.ts
import { create } from "zustand";

export type StorePrice = {
  /** The store's own formatted price, e.g. "4,99 €" or "$4.99". */
  displayPrice: string;
  currency: string;
};

type StoreCatalogState = {
  /** The App Store / Google Play connection is up (prices and purchases work). */
  connected: boolean;
  /** The first connection attempt has finished (either way). */
  checked: boolean;
  prices: Record<string, StorePrice>;
  setConnection: (connected: boolean) => void;
  mergePrices: (prices: Record<string, StorePrice>) => void;
};

/** What the native store told us: connection state and localized prices per SKU. */
export const useStoreCatalog = create<StoreCatalogState>()((set) => ({
  connected: false,
  checked: false,
  prices: {},
  setConnection: (connected) => set({ connected, checked: true }),
  mergePrices: (prices) => set((s) => ({ prices: { ...s.prices, ...prices } })),
}));
