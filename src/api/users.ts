import { apiDelete, apiGet, apiPost } from "./client";
import type { PremiumTier } from "../types/user";

/** Membership fields every user response carries. */
export type MembershipFields = {
  isPremium: boolean;
  premiumTier?: PremiumTier;
  premiumLifetime?: boolean;
  premiumExpiresAt?: string | null;
  premiumManageable?: boolean;
  hasActiveStoreSubscription?: boolean;
  purchasedCharacterIds?: string[];
};

export type LoginUserResponse = MembershipFields & {
  id: string;
  name: string;
  email?: string | null;
  provider?: string | null;
  isGuest: boolean;
  lang?: string | null;
  isPremium: boolean;
  createdAt: string;
  lastLoggedIn: string;
  unlockedCharacterIds: string[];
  purchasedProductIds: string[];
  /** Sent to the stores (appAccountToken / obfuscatedAccountId); only create / login return it. */
  storeAccountToken?: string;
};

/** POST /users answer: the new user, with their store account token. */
export type CreatedUserResponse = MembershipFields & {
  id: string;
  storeAccountToken: string;
};

/** The user's current membership (for refreshing after a purchase or on focus). */
export async function fetchMembership(userId: string) {
  return apiGet<MembershipFields>(`/users/${encodeURIComponent(userId)}`);
}

export async function loginWithEmailPassword(email: string, password: string) {
  return apiPost<LoginUserResponse>(
    "/users/login",
    { email, password },
    { skipAuth: true },
  );
}

/** Puts a device guest on the backend (needed before its first store purchase). */
export async function createGuestUser(input: { id: string; name: string; lang?: string }) {
  return apiPost<CreatedUserResponse>(
    "/users",
    { ...input, isGuest: true },
    { skipAuth: true },
  );
}

export async function fetchDevLoginUsers() {
  return apiGet<{ items: Array<{ name: string; email: string }> }>(
    "/users/dev-login-users",
    { skipAuth: true },
  );
}

/**
 * Deletes (anonymizes) the signed-in account. The backend identifies the
 * caller by their secret store account token; answers 204, also when repeated.
 */
export async function deleteMyAccount(storeAccountToken: string) {
  return apiDelete<void>("/users/me", {
    headers: { "x-store-account-token": storeAccountToken },
  });
}
