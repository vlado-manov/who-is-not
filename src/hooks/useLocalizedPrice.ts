// src/hooks/useLocalizedPrice.ts
import { formatPrice } from "../game/unlocks";
import { FALLBACK_CURRENCY } from "../services/iapConstants";
import { useStoreCatalog, type StorePrice } from "../store/useStoreCatalog";

/** The store's own price for a SKU, or null while it is unknown. */
export function useStorePrice(sku: string | null | undefined): StorePrice | null {
  return useStoreCatalog((s) => (sku ? (s.prices[sku] ?? null) : null));
}

/**
 * The price to show for a SKU: the App Store / Google Play price in the
 * player's currency, else the fallback price formatted in the app language.
 */
export function useLocalizedPrice(
  sku: string | null | undefined,
  fallbackCents: number | null | undefined,
  fallbackCurrency: string = FALLBACK_CURRENCY,
): string {
  const store = useStorePrice(sku);
  return store?.displayPrice ?? formatPrice(fallbackCents, fallbackCurrency);
}
