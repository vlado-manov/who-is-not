/**
 * Receives every purchase the App Store / Google Play delivers (a new one, an
 * Ask to Buy approved later, a renewal, one left unfinished by a crash), sends
 * it to the backend and settles the purchase() call waiting for it.
 *
 * Finishing (iOS only — the backend acknowledges Google purchases itself):
 * - granted / already processed / revoked: finish;
 * - another account owns it, or the backend rejects it for good (400): finish,
 *   nothing will ever change its answer;
 * - pending (202), server or network trouble: leave it unfinished, so the store
 *   delivers it again and the next launch retries.
 */
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { purchaseErrorListener, purchaseUpdatedListener, type Purchase } from "expo-iap";

import {
  IAPService,
  heroStoreSkus,
  purchaseKey,
  resultFromStoreError,
  type IapPurchaseResult,
} from "./iapService";
import { applyGrant } from "./purchases";
import {
  postAppleTransaction,
  postGoogleTransaction,
  type StoreGrantResult,
  type StorePendingResult,
  type StoreSubmitMode,
} from "../api/store";
import { ApiError } from "../api/types";
import { useAuthStore } from "../store/useUserStore";
import { useHeroesStore } from "../store/useHeroesStore";

/** Purchases already settled with the backend on this install (not re-sent at start-up). */
const SYNCED_STORAGE_KEY = "iap-synced-purchases";
const MAX_SYNCED_KEYS = 300;

/** Another account owns the purchase: "use Restore" on that device moves it. */
const OWNED_BY_OTHER_CODES: ReadonlySet<string> = new Set([
  "STORE_TRANSACTION_OWNED_BY_OTHER",
  "STORE_TOKEN_MISMATCH",
]);

/** The backend will never accept this purchase: finish it so it stops coming back. */
const PERMANENT_ERROR_CODES: ReadonlySet<string> = new Set([
  "STORE_SIGNATURE_INVALID",
  "STORE_BUNDLE_MISMATCH",
  "STORE_ENVIRONMENT_REJECTED",
  "IAP_PRODUCT_UNKNOWN",
  "IAP_PRODUCT_MISMATCH",
  "STORE_SUBSCRIPTION_NO_EXPIRY",
  "STORE_QUANTITY_UNSUPPORTED",
  "STORE_REFUND_VIA_STORE",
  "STORE_PURCHASE_CANCELED",
  "STORE_PURCHASE_NOT_FOUND",
]);

type SubmitOutcome = { finish: boolean; result: IapPurchaseResult };

const inFlight = new Set<string>();

async function loadSyncedKeys(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(SYNCED_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : []);
  } catch {
    return new Set();
  }
}

async function rememberSynced(key: string): Promise<void> {
  const keys = [...(await loadSyncedKeys()), key];
  try {
    await AsyncStorage.setItem(
      SYNCED_STORAGE_KEY,
      JSON.stringify([...new Set(keys)].slice(-MAX_SYNCED_KEYS)),
    );
  } catch {
    // Only costs a repeated (idempotent) sync on the next launch.
  }
}

function postPurchase(
  purchase: Purchase,
  token: string,
  userId: string,
  mode: StoreSubmitMode,
): Promise<StoreGrantResult | StorePendingResult> {
  if (Platform.OS === "ios") {
    return postAppleTransaction({ userId, signedTransaction: token, mode });
  }
  return postGoogleTransaction({
    userId,
    productId: purchase.productId,
    purchaseToken: token,
    mode,
  });
}

async function submit(
  purchase: Purchase,
  token: string,
  userId: string,
  mode: StoreSubmitMode,
): Promise<SubmitOutcome> {
  try {
    const response = await postPurchase(purchase, token, userId, mode);
    if (response.status === "PENDING") return { finish: false, result: { status: "pending" } };
    applyGrant(response.grant);
    return {
      finish: true,
      result:
        response.status === "REVOKED"
          ? { status: "failed", reason: "failed" }
          : { status: "granted", grant: response.grant },
    };
  } catch (error) {
    const code = error instanceof ApiError ? String(error.code) : "";
    if (OWNED_BY_OTHER_CODES.has(code)) {
      return { finish: true, result: { status: "failed", reason: "owned_by_other" } };
    }
    if (PERMANENT_ERROR_CODES.has(code)) {
      return { finish: true, result: { status: "failed", reason: "failed" } };
    }
    return { finish: false, result: { status: "failed", reason: "confirm_later" } };
  }
}

/** One delivered purchase: to the backend, then finish (iOS) and settle the waiting call. */
async function handlePurchase(purchase: Purchase): Promise<void> {
  const sku = purchase.productId;
  const key = purchaseKey(purchase);
  const token = purchase.purchaseToken;
  if (!key || !token || inFlight.has(key)) return;

  // Ask to Buy: StoreKit has no signed transaction to send until it is approved.
  if (Platform.OS === "ios" && purchase.purchaseState === "pending") {
    IAPService.settlePurchase(sku, { status: "pending" });
    return;
  }
  const user = useAuthStore.getState().user;
  if (!user.storeAccountToken) {
    // Left unfinished: sent once this device has an account the backend knows.
    IAPService.settlePurchase(sku, { status: "failed", reason: "no_account" });
    return;
  }

  inFlight.add(key);
  try {
    const mode: StoreSubmitMode = IAPService.hasPendingPurchase(sku) ? "purchase" : "sync";
    const outcome = await submit(purchase, token, user.id, mode);
    if (outcome.finish) {
      await IAPService.finish(purchase);
      await rememberSynced(key);
    }
    IAPService.settlePurchase(sku, outcome.result);
  } finally {
    inFlight.delete(key);
  }
}

function handleStoreError(error: { code?: string; productId?: string | null }): void {
  const result = resultFromStoreError(error);
  if (error.productId) IAPService.settlePurchase(error.productId, result);
  else IAPService.settleOnlyPendingPurchase(result);
}

/** Google Play: bought but not acknowledged yet (the backend never saw it). */
function isUnacknowledgedAndroid(purchase: Purchase): boolean {
  if (purchase.purchaseState !== "purchased") return false;
  return !("isAcknowledgedAndroid" in purchase && purchase.isAcknowledgedAndroid);
}

/** Start-up: anything the store holds that this install has not settled with the backend. */
async function syncUnsettledPurchases(): Promise<void> {
  if (!IAPService.available || !useAuthStore.getState().user.storeAccountToken) return;
  const synced = await loadSyncedKeys();
  const purchases = await IAPService.availablePurchases();
  for (const purchase of purchases) {
    const key = purchaseKey(purchase);
    if (!key || synced.has(key)) continue;
    if (Platform.OS === "android" && !isUnacknowledgedAndroid(purchase)) continue;
    await handlePurchase(purchase);
  }
}

/**
 * Mounted once (App.tsx). Listeners go first so StoreKit's unfinished
 * transactions, delivered right after the connection opens, are not missed.
 */
export function startIapListener(): () => void {
  let subscriptions: { remove: () => void }[];
  try {
    subscriptions = [
      purchaseUpdatedListener((purchase) => void handlePurchase(purchase)),
      purchaseErrorListener((error) => handleStoreError(error)),
    ];
  } catch {
    // No native store module in this build (Expo Go): purchases stay unavailable.
    return () => {};
  }
  IAPService.setListening(true);
  void IAPService.init().then((connected) => {
    if (connected) void syncUnsettledPurchases();
  });

  // Hero and skin prices once the heroes are loaded; a new account token may unlock a sync.
  const stopHeroes = useHeroesStore.subscribe(() => {
    void IAPService.ensureProducts(heroStoreSkus());
  });
  const stopUser = useAuthStore.subscribe((state, prev) => {
    const token = state.user.storeAccountToken;
    if (token && token !== prev.user.storeAccountToken) void syncUnsettledPurchases();
  });

  return () => {
    subscriptions.forEach((s) => s.remove());
    stopHeroes();
    stopUser();
    IAPService.setListening(false);
  };
}
