/**
 * The native store (App Store / Google Play) through expo-iap: connection,
 * localized prices, starting a purchase, restore.
 *
 * A purchase's result never comes back from `requestPurchase` itself: the
 * store delivers it to `purchaseUpdatedListener` (services/iapListener.ts),
 * which sends it to the backend and then settles the `purchase()` call waiting
 * for that SKU here.
 *
 * Google purchases are acknowledged / consumed by the backend, never by the app
 * (expo-iap's finishTransaction would acknowledge them a second time).
 */
import { Platform } from "react-native";
import {
  ErrorCode,
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  initConnection,
  endConnection,
  requestPurchase,
  restorePurchases as syncStorePurchases,
  type Product,
  type ProductSubscription,
  type Purchase,
  type RequestPurchaseProps,
  type SubscriptionReplacementModeAndroid,
} from "expo-iap";

import {
  ANDROID_MONTHLY_BASE_PLAN,
  FIXED_IN_APP_SKUS,
  IAP_SKUS,
  SUBSCRIPTION_SKUS,
  isConsumableSku,
  isSubscriptionSku,
} from "./iapConstants";
import {
  postAppleRestore,
  postGoogleRestore,
  type StoreGrant,
  type StoreRestoreResult,
} from "../api/store";
import { ApiError } from "../api/types";
import { unlockOf } from "../game/unlocks";
import { useHeroesStore } from "../store/useHeroesStore";
import { useStoreCatalog, type StorePrice } from "../store/useStoreCatalog";

export type IapFailureReason =
  /** No store connection (Expo Go, no Play Store, offline) or the product is not on sale. */
  | "unavailable"
  /** The purchase belongs to another account of this game. */
  | "owned_by_other"
  /** The store says it is already owned (restore brings it back). */
  | "already_owned"
  /** Paid, but our server could not confirm it yet: retried on the next launch. */
  | "confirm_later"
  /** No account token to tie the purchase to. */
  | "no_account"
  | "failed";

export type IapPurchaseResult =
  | { status: "granted"; grant: StoreGrant }
  | { status: "pending" }
  | { status: "cancelled" }
  | { status: "failed"; reason: IapFailureReason };

export type IapRestoreResult =
  | { status: "restored"; result: StoreRestoreResult }
  | { status: "nothing" }
  | { status: "failed"; reason: "unavailable" | "rate_limited" | "failed" };

type AnyProduct = Product | ProductSubscription;

/** The backend takes at most this many transactions per restore. */
const MAX_RESTORE_ITEMS = 100;
const HTTP_TOO_MANY_REQUESTS = 429;

const UNAVAILABLE_CODES: ReadonlySet<string> = new Set([
  ErrorCode.ActivityUnavailable,
  ErrorCode.BillingUnavailable,
  ErrorCode.ConnectionClosed,
  ErrorCode.FeatureNotSupported,
  ErrorCode.IapNotAvailable,
  ErrorCode.InitConnection,
  ErrorCode.ItemUnavailable,
  ErrorCode.NetworkError,
  ErrorCode.NotPrepared,
  ErrorCode.QueryProduct,
  ErrorCode.ServiceDisconnected,
  ErrorCode.ServiceTimeout,
  ErrorCode.SkuNotFound,
]);

const failed = (reason: IapFailureReason): IapPurchaseResult => ({ status: "failed", reason });

/** A store error (thrown by requestPurchase or sent to purchaseErrorListener) as a result. */
export function resultFromStoreError(error: unknown): IapPurchaseResult {
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  if (code === ErrorCode.UserCancelled) return { status: "cancelled" };
  if (code === ErrorCode.DeferredPayment || code === ErrorCode.Pending) return { status: "pending" };
  if (code === ErrorCode.AlreadyOwned) return failed("already_owned");
  if (UNAVAILABLE_CODES.has(code)) return failed("unavailable");
  return failed("failed");
}

/** Store ids of every hero and skin the backend sells. */
export function heroStoreSkus(): string[] {
  const skus = new Set<string>();
  for (const hero of useHeroesStore.getState().heroes) {
    for (const item of [hero, ...(hero.skins ?? [])]) {
      const sku = unlockOf(item).storeProductId;
      if (sku) skus.add(sku);
    }
  }
  return [...skus];
}

/** The Android key of a purchase (its token); the iOS one is the transaction id. */
export function purchaseKey(purchase: Purchase): string | null {
  if (Platform.OS === "ios") {
    return "transactionId" in purchase && purchase.transactionId
      ? purchase.transactionId
      : purchase.id;
  }
  return purchase.purchaseToken ?? null;
}

class IapService {
  private connected = false;
  private connecting: Promise<boolean> | null = null;
  private products = new Map<string, AnyProduct>();
  /** SKUs asked for already (found or not), so they are not fetched again. */
  private requestedSkus = new Set<string>();
  /** purchase() calls waiting for the listener, by SKU. */
  private pending = new Map<string, (result: IapPurchaseResult) => void>();
  private listening = false;

  get available(): boolean {
    return this.connected;
  }

  /** Connects once (retried on the next call after a failure) and loads prices. */
  init(): Promise<boolean> {
    if (this.connected) return Promise.resolve(true);
    if (this.connecting) return this.connecting;
    const attempt = this.connect().then(
      (connected) => {
        this.connecting = null;
        return connected;
      },
      () => {
        this.connecting = null;
        return false;
      },
    );
    this.connecting = attempt;
    return attempt;
  }

  private async connect(): Promise<boolean> {
    if (Platform.OS === "ios" || Platform.OS === "android") {
      try {
        this.connected = (await initConnection()) === true;
      } catch {
        // No native module (Expo Go) or no store on the device.
        this.connected = false;
      }
    }
    useStoreCatalog.getState().setConnection(this.connected);
    if (this.connected) {
      await this.ensureProducts([...FIXED_IN_APP_SKUS, ...SUBSCRIPTION_SKUS, ...heroStoreSkus()]);
    }
    return this.connected;
  }

  /** Loads the store's product (and its price) for SKUs not asked for yet. */
  async ensureProducts(skus: readonly string[]): Promise<void> {
    if (!this.connected) return;
    const missing = [...new Set(skus)].filter((sku) => !this.requestedSkus.has(sku));
    if (missing.length === 0) return;
    missing.forEach((sku) => this.requestedSkus.add(sku));
    const subs = missing.filter(isSubscriptionSku);
    const inApp = missing.filter((sku) => !isSubscriptionSku(sku));
    const batches: Promise<void>[] = [];
    if (inApp.length) batches.push(this.fetchBatch(inApp, "in-app"));
    if (subs.length) batches.push(this.fetchBatch(subs, "subs"));
    await Promise.all(batches);
  }

  private async fetchBatch(skus: string[], type: "in-app" | "subs"): Promise<void> {
    try {
      const found = ((await fetchProducts({ skus, type })) ?? []) as AnyProduct[];
      const prices: Record<string, StorePrice> = {};
      for (const product of found) {
        this.products.set(product.id, product);
        if (product.displayPrice) {
          prices[product.id] = { displayPrice: product.displayPrice, currency: product.currency };
        }
      }
      useStoreCatalog.getState().mergePrices(prices);
    } catch {
      // Asked again on the next launch.
      skus.forEach((sku) => this.requestedSkus.delete(sku));
    }
  }

  getLocalizedPrice(sku: string): string | null {
    return useStoreCatalog.getState().prices[sku]?.displayPrice ?? null;
  }

  /** iapListener is running: purchases can be delivered. */
  setListening(listening: boolean): void {
    this.listening = listening;
  }

  hasPendingPurchase(sku: string): boolean {
    return this.pending.has(sku);
  }

  /** Ends the purchase() call waiting for this SKU (no-op when none is). */
  settlePurchase(sku: string, result: IapPurchaseResult): void {
    const resolve = this.pending.get(sku);
    if (!resolve) return;
    this.pending.delete(sku);
    resolve(result);
  }

  /** A store error without a product id: it can only be about the one open purchase. */
  settleOnlyPendingPurchase(result: IapPurchaseResult): void {
    if (this.pending.size !== 1) return;
    const [sku] = this.pending.keys();
    this.settlePurchase(sku, result);
  }

  /**
   * Opens the store's purchase sheet for a SKU. `accountToken` ties the
   * purchase to this user (Apple appAccountToken / Google obfuscatedAccountId).
   */
  async purchase(sku: string, accountToken: string): Promise<IapPurchaseResult> {
    if (!(await this.init()) || !this.listening) return failed("unavailable");
    if (this.pending.has(sku)) return failed("failed");
    await this.ensureProducts([sku]);
    const request = await this.buildRequest(sku, accountToken);
    if (!request) return failed("unavailable");

    const result = new Promise<IapPurchaseResult>((resolve) => this.pending.set(sku, resolve));
    try {
      await requestPurchase(request);
    } catch (error) {
      this.settlePurchase(sku, resultFromStoreError(error));
    }
    return result;
  }

  private async buildRequest(
    sku: string,
    accountToken: string,
  ): Promise<RequestPurchaseProps | null> {
    const product = this.products.get(sku);
    if (!product) return null;
    const subscription = isSubscriptionSku(sku);

    if (Platform.OS === "ios") {
      const apple = { sku, appAccountToken: accountToken };
      return subscription
        ? { type: "subs", request: { apple } }
        : { type: "in-app", request: { apple } };
    }

    if (!subscription) {
      return {
        type: "in-app",
        request: { google: { skus: [sku], obfuscatedAccountId: accountToken } },
      };
    }
    const offerToken = this.monthlyOfferToken(product);
    if (!offerToken) return null;
    const replacement = await this.androidReplacement(sku);
    return {
      type: "subs",
      request: {
        google: {
          skus: [sku],
          obfuscatedAccountId: accountToken,
          subscriptionOffers: [{ sku, offerToken }],
          ...(replacement && {
            purchaseToken: replacement.purchaseToken,
            subscriptionProductReplacementParams: {
              oldProductId: replacement.oldProductId,
              replacementMode: replacement.mode,
            },
          }),
        },
      },
    };
  }

  /** The base plan's offer token (Google Play), preferring the plain base plan. */
  private monthlyOfferToken(product: AnyProduct): string | null {
    if (product.platform !== "android" || product.type !== "subs") return null;
    const offers = product.subscriptionOffers.filter(
      (offer) => offer.basePlanIdAndroid === ANDROID_MONTHLY_BASE_PLAN && offer.offerTokenAndroid,
    );
    const basePlan = offers.find((offer) => offer.id === ANDROID_MONTHLY_BASE_PLAN) ?? offers[0];
    return basePlan?.offerTokenAndroid ?? null;
  }

  /**
   * Premium ⇄ Expert monthly on Google Play: the new plan replaces the active
   * one (moving up starts now with the unused time credited; moving down waits
   * for the renewal). Apple handles this itself inside the subscription group.
   */
  private async androidReplacement(sku: string): Promise<{
    purchaseToken: string;
    oldProductId: string;
    mode: SubscriptionReplacementModeAndroid;
  } | null> {
    const other =
      sku === IAP_SKUS.EXPERT_MONTHLY
        ? IAP_SKUS.PREMIUM_MONTHLY
        : sku === IAP_SKUS.PREMIUM_MONTHLY
          ? IAP_SKUS.EXPERT_MONTHLY
          : null;
    if (!other) return null;
    const active = (await this.availablePurchases()).find(
      (p) => p.productId === other && p.purchaseState === "purchased" && p.purchaseToken,
    );
    if (!active?.purchaseToken) return null;
    return {
      purchaseToken: active.purchaseToken,
      oldProductId: other,
      mode: sku === IAP_SKUS.EXPERT_MONTHLY ? "with-time-proration" : "deferred",
    };
  }

  /** What the store holds for this store account (empty when unreachable). */
  async availablePurchases(): Promise<Purchase[]> {
    if (!this.connected) return [];
    try {
      return await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
    } catch {
      return [];
    }
  }

  /** iOS: removes the transaction from StoreKit's queue. Android: nothing (the server acknowledges). */
  async finish(purchase: Purchase): Promise<void> {
    if (Platform.OS !== "ios") return;
    try {
      await finishTransaction({ purchase, isConsumable: isConsumableSku(purchase.productId) });
    } catch {
      // Still unfinished: StoreKit delivers it again on the next launch.
    }
  }

  /** "Restore purchases": sends everything the store account owns to the backend. */
  async restore(userId: string): Promise<IapRestoreResult> {
    if (!(await this.init())) return { status: "failed", reason: "unavailable" };
    try {
      await syncStorePurchases();
    } catch {
      // The App Store sync can be dismissed; what is on the device is still sent.
    }
    const purchases = await this.availablePurchases();
    try {
      const result =
        Platform.OS === "ios"
          ? await this.restoreApple(userId, purchases)
          : await this.restoreGoogle(userId, purchases);
      return result ? { status: "restored", result } : { status: "nothing" };
    } catch (error) {
      const rateLimited = error instanceof ApiError && error.status === HTTP_TOO_MANY_REQUESTS;
      return { status: "failed", reason: rateLimited ? "rate_limited" : "failed" };
    }
  }

  private async restoreApple(
    userId: string,
    purchases: Purchase[],
  ): Promise<StoreRestoreResult | null> {
    const signed = purchases.filter((p) => !!p.purchaseToken).slice(0, MAX_RESTORE_ITEMS);
    if (signed.length === 0) return null;
    const result = await postAppleRestore({
      userId,
      signedTransactions: signed.map((p) => p.purchaseToken as string),
    });
    const settled = new Set(
      result.items
        .filter((item) => item.status !== "FAILED" && item.status !== "PENDING")
        .map((item) => item.transactionId),
    );
    await Promise.all(
      signed.filter((p) => settled.has(purchaseKey(p))).map((p) => this.finish(p)),
    );
    return result;
  }

  private async restoreGoogle(
    userId: string,
    purchases: Purchase[],
  ): Promise<StoreRestoreResult | null> {
    const refs = purchases
      .filter((p) => !!p.purchaseToken)
      .slice(0, MAX_RESTORE_ITEMS)
      .map((p) => ({ productId: p.productId, purchaseToken: p.purchaseToken as string }));
    if (refs.length === 0) return null;
    return postGoogleRestore({ userId, purchases: refs });
  }

  async disconnect(): Promise<void> {
    this.pending.forEach((resolve) => resolve(failed("unavailable")));
    this.pending.clear();
    if (!this.connected) return;
    this.connected = false;
    useStoreCatalog.getState().setConnection(false);
    try {
      await endConnection();
    } catch {
      // Already closed.
    }
  }
}

export const IAPService = new IapService();
