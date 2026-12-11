/**
 * IAP Product IDs — must match exactly what is configured in
 * App Store Connect (iOS) and Google Play Console (Android).
 *
 * Heroes and skins are not listed here: each one's store id comes from the
 * backend (`unlockOf(character).storeProductId`).
 */
export const IAP_SKUS = {
  // ── Membership ────────────────────────────────────────────────────────────
  // Premium monthly and Expert monthly belong in ONE App Store subscription
  // group (Expert ranked higher) so moving up is an upgrade, not a second bill.
  // Expert lifetime is a non-consumable (iOS) / one-time product (Android).
  PREMIUM_MONTHLY: "com.whoisnot.premium.monthly",
  EXPERT_MONTHLY: "com.whoisnot.expert.monthly",
  EXPERT_LIFETIME: "com.whoisnot.expert.lifetime",

  // ── Bundles ────────────────────────────────────────────────────────────────
  BUNDLE_TROUBLEMAKERS: "com.whoisnot.bundle.troublemakers",
  BUNDLE_ALL_HEROES: "com.whoisnot.bundle.all_heroes",

  // ── Tips for the developer ("Support the game") ──────────────────────────
  // Consumables (iOS) / consumed one-time products (Android): they unlock
  // nothing and can be bought again. Stores only sell fixed prices, so "other"
  // offers bigger fixed amounts rather than a free-typed sum.
  TIP_1: "com.whoisnot.tip.1",
  TIP_3: "com.whoisnot.tip.3",
  TIP_5: "com.whoisnot.tip.5",
  TIP_10: "com.whoisnot.tip.10",
  TIP_50: "com.whoisnot.tip.50",
  TIP_100: "com.whoisnot.tip.100",
  TIP_250: "com.whoisnot.tip.250",
} as const;

export type IapSku = (typeof IAP_SKUS)[keyof typeof IAP_SKUS];

/** Auto-renewable subscriptions. */
export const SUBSCRIPTION_SKUS: readonly string[] = [
  IAP_SKUS.PREMIUM_MONTHLY,
  IAP_SKUS.EXPERT_MONTHLY,
];

/** "Support the game": the main amounts, then the ones behind "Other". */
export const TIP_SKUS = {
  main: [IAP_SKUS.TIP_1, IAP_SKUS.TIP_3, IAP_SKUS.TIP_5, IAP_SKUS.TIP_10],
  more: [IAP_SKUS.TIP_50, IAP_SKUS.TIP_100, IAP_SKUS.TIP_250],
} as const;

const ALL_TIP_SKUS: readonly string[] = [...TIP_SKUS.main, ...TIP_SKUS.more];

/** One-time products the app always knows (heroes and skins come from the backend). */
export const FIXED_IN_APP_SKUS: readonly string[] = [
  IAP_SKUS.EXPERT_LIFETIME,
  IAP_SKUS.BUNDLE_TROUBLEMAKERS,
  IAP_SKUS.BUNDLE_ALL_HEROES,
  ...ALL_TIP_SKUS,
];

export const isSubscriptionSku = (sku: string) => SUBSCRIPTION_SKUS.includes(sku);

/** Tips are consumed: finishing them on iOS must say so. */
export const isConsumableSku = (sku: string) => ALL_TIP_SKUS.includes(sku);

/** Google Play base plan of both monthly subscriptions. */
export const ANDROID_MONTHLY_BASE_PLAN = "monthly";

export const FALLBACK_CURRENCY = "EUR";

/** A hero or a skin when neither the store nor the backend gives a price. */
export const HERO_FALLBACK_CENTS = 199;
export const SKIN_FALLBACK_CENTS = 149;

/** A tip's SKU ends in its amount in euros: "com.whoisnot.tip.5" → €5. */
const tipFallbackPrices = () =>
  ALL_TIP_SKUS.reduce<Record<string, { cents: number; currency: string }>>((prices, sku) => {
    prices[sku] = { cents: Number(sku.split(".").pop()) * 100, currency: FALLBACK_CURRENCY };
    return prices;
  }, {});

/** Price in cents (EUR) when the store's own price is not available. */
export const IAP_FALLBACK_PRICES: Record<string, { cents: number; currency: string }> = {
  [IAP_SKUS.PREMIUM_MONTHLY]: { cents: 599, currency: FALLBACK_CURRENCY },
  [IAP_SKUS.EXPERT_MONTHLY]: { cents: 1599, currency: FALLBACK_CURRENCY },
  [IAP_SKUS.EXPERT_LIFETIME]: { cents: 11999, currency: FALLBACK_CURRENCY },
  [IAP_SKUS.BUNDLE_TROUBLEMAKERS]: { cents: 399, currency: FALLBACK_CURRENCY },
  [IAP_SKUS.BUNDLE_ALL_HEROES]: { cents: 1099, currency: FALLBACK_CURRENCY },
  ...tipFallbackPrices(),
};

/** Membership plans: what each SKU gives. */
export const TIER_PLANS = {
  premium_monthly: { sku: IAP_SKUS.PREMIUM_MONTHLY, tier: "PREMIUM", lifetime: false },
  expert_monthly: { sku: IAP_SKUS.EXPERT_MONTHLY, tier: "EXPERT", lifetime: false },
  expert_lifetime: { sku: IAP_SKUS.EXPERT_LIFETIME, tier: "EXPERT", lifetime: true },
} as const;

export type TierPlan = keyof typeof TIER_PLANS;

/** A plan's fallback price (when the store price is unknown). */
export function tierPlanCents(plan: TierPlan): { cents: number; currency: string } {
  return IAP_FALLBACK_PRICES[TIER_PLANS[plan].sku];
}
