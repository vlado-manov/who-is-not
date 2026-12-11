import { apiPost } from "./client";
import type { PremiumTier } from "../types/user";

/**
 * Store purchase endpoints (backend `modules/store`). Errors throw `ApiError`
 * with the backend's `code` (e.g. STORE_TRANSACTION_OWNED_BY_OTHER) and HTTP status.
 */

export type StoreSubmitMode = "purchase" | "sync";

/** What the user owns after a purchase / restore was applied. */
export type StoreGrant = {
  unlockedCharacterIds: string[];
  tier: PremiumTier;
  lifetime: boolean;
  expiresAt: string | null;
  isPremium: boolean;
};

export type StoreGrantResult = {
  /** REVOKED: the store already took the purchase back; nothing was granted. */
  status: "GRANTED" | "ALREADY_PROCESSED" | "REVOKED";
  transactionId: string;
  productId: string;
  storeProductId: string;
  grant: StoreGrant;
};

/** Google Play only (HTTP 202): the payment is still pending. */
export type StorePendingResult = {
  status: "PENDING";
  transactionId: string;
  productId: string;
  storeProductId: string;
};

export type StoreRestoreItem = {
  transactionId: string | null;
  storeProductId: string | null;
  status: StoreGrantResult["status"] | "FAILED" | "PENDING";
  transferred?: boolean;
  /** Error code when FAILED. */
  error?: string;
};

export type StoreRestoreResult = {
  restored: number;
  transferred: number;
  items: StoreRestoreItem[];
  grant: StoreGrant;
};

/** Store requests verify a signature / call Google: give them more time than the default. */
const STORE_TIMEOUT_MS = 20_000;
const STORE_OPTIONS = { timeoutMs: STORE_TIMEOUT_MS } as const;

export function postAppleTransaction(body: {
  userId: string;
  signedTransaction: string;
  mode: StoreSubmitMode;
}) {
  return apiPost<StoreGrantResult>("/store/apple/transactions", body, STORE_OPTIONS);
}

export function postAppleRestore(body: { userId: string; signedTransactions: string[] }) {
  return apiPost<StoreRestoreResult>("/store/apple/restore", body, STORE_OPTIONS);
}

export function postGoogleTransaction(body: {
  userId: string;
  productId: string;
  purchaseToken: string;
  mode: StoreSubmitMode;
}) {
  return apiPost<StoreGrantResult | StorePendingResult>(
    "/store/google/transactions",
    body,
    STORE_OPTIONS,
  );
}

export function postGoogleRestore(body: {
  userId: string;
  purchases: { productId: string; purchaseToken: string }[];
}) {
  return apiPost<StoreRestoreResult>("/store/google/restore", body, STORE_OPTIONS);
}
