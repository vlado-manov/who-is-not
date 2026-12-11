// src/services/purchases.ts
import { IAPService, type IapFailureReason } from "./iapService";
import { TIER_PLANS, type TierPlan } from "./iapConstants";
import type { StoreGrant, StoreRestoreResult } from "../api/store";
import { useDemoUnlocks } from "../store/useDemoUnlocks";
import { useAuthStore } from "../store/useUserStore";
import { useHeroesStore } from "../store/useHeroesStore";

/** Every hero and outfit (Expert unlocks them all). */
function allHeroAndSkinIds(): string[] {
  return useHeroesStore
    .getState()
    .heroes.reduce<string[]>(
      (ids, hero) => ids.concat(hero.id, (hero.skins ?? []).map((s) => s.id)),
      [],
    );
}

/**
 * Demo purchases: every purchase succeeds without payment and unlocks for this
 * session only. Development builds only, and only when asked for with
 * EXPO_PUBLIC_DEMO_PURCHASES=true (local .env). Release builds can never turn
 * it on, so a store build without the variable never unlocks for free.
 */
export const DEMO_PURCHASES =
  __DEV__ && process.env.EXPO_PUBLIC_DEMO_PURCHASES === "true";

const DEMO_DELAY_MS = 700;

export type PurchaseItem =
  | {
      kind: "HERO" | "SKIN" | "BUNDLE";
      /** Heroes / skins the purchase unlocks. */
      characterIds: string[];
      /** Backend product id and the Apple / Google id, when they exist. */
      productId: string | null;
      storeProductId: string | null;
    }
  | {
      /** A membership: Premium monthly, Expert monthly or Expert lifetime. */
      kind: "TIER";
      plan: TierPlan;
    }
  | {
      /** A tip for the developer: unlocks nothing. */
      kind: "TIP";
      sku: string;
    };

export type PurchaseFailure = IapFailureReason;

export type PurchaseOutcome = {
  success: boolean;
  unlockedIds: string[];
  /** The player closed the store sheet: say nothing. */
  cancelled?: boolean;
  /** Waiting for Ask to Buy / a pending payment: unlocks once it goes through. */
  pending?: boolean;
  /** Why it did not go through (the screen picks the translated message). */
  failure?: PurchaseFailure;
};

export type RestoreOutcome =
  | { status: "restored"; restored: number; transferred: number }
  | { status: "nothing" }
  | { status: "failed"; reason: "unavailable" | "rate_limited" | "no_account" | "failed" };

/**
 * Puts a store grant (the user's whole ownership after the purchase) on the
 * signed-in user, then re-reads the membership from the backend.
 */
export function applyGrant(grant: StoreGrant): void {
  const auth = useAuthStore.getState();
  auth.patchUser((prev) => ({
    unlockedCharacterIds: [
      ...new Set([...(prev.unlockedCharacterIds ?? []), ...grant.unlockedCharacterIds]),
    ],
    isPremium: grant.isPremium,
    premiumTier: grant.tier,
    premiumLifetime: grant.lifetime,
    premiumExpiresAt: grant.expiresAt,
  }));
  void auth.refreshEntitlements();
}

function demoPurchase(item: PurchaseItem): PurchaseOutcome {
  const demo = useDemoUnlocks.getState();
  if (item.kind === "TIP") return { success: true, unlockedIds: [] };
  if (item.kind === "TIER") {
    const plan = TIER_PLANS[item.plan];
    // A cheaper plan never replaces a better one.
    const keep = demo.tier === "EXPERT" && plan.tier === "PREMIUM";
    if (!keep) demo.setTier(plan.tier, plan.lifetime || (demo.tier === plan.tier && demo.lifetime));
    // Expert opens every hero and outfit (not "bought": no online place).
    const unlockedIds = plan.tier === "EXPERT" ? allHeroAndSkinIds() : [];
    if (unlockedIds.length) demo.add(unlockedIds);
    return { success: true, unlockedIds };
  }
  // Heroes and bundles bought one by one count for the online place.
  demo.add(item.characterIds, { purchased: item.kind !== "SKIN" });
  return { success: true, unlockedIds: item.characterIds };
}

/** The App Store / Google Play product id of what is being bought. */
function skuOf(item: PurchaseItem): string | null {
  if (item.kind === "TIP") return item.sku;
  if (item.kind === "TIER") return TIER_PLANS[item.plan].sku;
  return item.storeProductId;
}

const failedWith = (failure: PurchaseFailure): PurchaseOutcome => ({
  success: false,
  unlockedIds: [],
  failure,
});

/**
 * The one way the app buys something (hero picker, store, premium sheets). The
 * UI never knows whether it was a demo or a real store purchase.
 */
export async function purchaseItem(item: PurchaseItem): Promise<PurchaseOutcome> {
  if (DEMO_PURCHASES) {
    await new Promise<void>((resolve) => setTimeout(() => resolve(), DEMO_DELAY_MS));
    return demoPurchase(item);
  }

  const sku = skuOf(item);
  if (!sku) return failedWith("unavailable");
  // Never open the store sheet without the token that ties the purchase to this user.
  const accountToken = await useAuthStore.getState().ensureStoreAccountToken();
  if (!accountToken) return failedWith("no_account");

  const result = await IAPService.purchase(sku, accountToken);
  switch (result.status) {
    case "granted":
      return {
        success: true,
        unlockedIds: item.kind === "TIER" || item.kind === "TIP" ? [] : item.characterIds,
      };
    case "cancelled":
      return { success: false, unlockedIds: [], cancelled: true };
    case "pending":
      return { success: false, unlockedIds: [], pending: true };
    case "failed":
      return failedWith(result.reason);
  }
}

function restoredOutcome(result: StoreRestoreResult): RestoreOutcome {
  applyGrant(result.grant);
  return result.restored > 0 || result.transferred > 0
    ? { status: "restored", restored: result.restored, transferred: result.transferred }
    : { status: "nothing" };
}

/** Restores real purchases (the store's "Restore" link). */
export async function restorePurchases(): Promise<RestoreOutcome> {
  if (DEMO_PURCHASES) return { status: "nothing" };
  const accountToken = await useAuthStore.getState().ensureStoreAccountToken();
  if (!accountToken) return { status: "failed", reason: "no_account" };
  const result = await IAPService.restore(useAuthStore.getState().user.id);
  if (result.status === "restored") return restoredOutcome(result.result);
  return result;
}
