import { apiDelete, apiGet, apiPatch, apiPost, apiRequest } from "../api/client";

export type AuthProvider = "APPLE" | "GOOGLE";

export type UserIdentity = { provider: AuthProvider; email: string | null };

export type UserSelf = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  locale?: string | null;
  country?: string | null;
  lang?: string | null;
  isGuest: boolean;
  isPremium: boolean;
  premiumTier: "NONE" | "PREMIUM" | "EXPERT";
  premiumLifetime: boolean;
  premiumExpiresAt: string | null;
  premiumManageable: boolean;
  hasActiveStoreSubscription: boolean;
  purchasedCharacterIds: string[];
  storeAccountToken: string;
  role: "USER" | "DEVELOPER";
  isDeveloper: boolean;
  identities: UserIdentity[];
};

export type AuthResult = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: UserSelf;
};

/** Proof that the caller already owns the guest whose purchases are merged on sign-in. */
export type AuthProof = { bearer?: string | null; storeAccountToken?: string | null };

function proofHeaders(proof: AuthProof): Record<string, string> {
  if (proof.bearer) return { Authorization: `Bearer ${proof.bearer}` };
  if (proof.storeAccountToken) return { "x-store-account-token": proof.storeAccountToken };
  return {};
}

export const authApi = {
  guest: () => apiPost<AuthResult>("/auth/guest", {}, { skipAuth: true }),

  claimGuest: (userId: string, storeAccountToken: string) =>
    apiPost<AuthResult>("/auth/guest/claim", { userId, storeAccountToken }, { skipAuth: true }),

  apple: (
    body: {
      identityToken: string;
      rawNonce: string;
      fullName?: { givenName?: string | null; familyName?: string | null };
      authorizationCode?: string | null;
    },
    proof: AuthProof,
  ) =>
    apiPost<AuthResult>("/auth/apple", body, {
      skipAuth: true,
      headers: proofHeaders(proof),
      timeoutMs: 15000,
    }),

  google: (idToken: string, proof: AuthProof) =>
    apiPost<AuthResult>(
      "/auth/google",
      { idToken },
      { skipAuth: true, headers: proofHeaders(proof), timeoutMs: 15000 },
    ),

  refresh: (refreshToken: string) =>
    apiPost<AuthResult>("/auth/refresh", { refreshToken }, { skipAuth: true }),

  logout: (refreshToken: string, all?: boolean) =>
    apiPost<void>("/auth/logout", { refreshToken, all }, { skipAuth: true }),

  me: () => apiGet<UserSelf>("/users/me"),

  updateMe: (patch: { name?: string; avatarUrl?: string; lang?: string }) =>
    apiPatch<UserSelf>("/users/me", patch),

  deleteMe: (appleAuthorizationCode?: string | null) =>
    appleAuthorizationCode
      ? apiRequest<void>("/users/me", { method: "DELETE", body: { appleAuthorizationCode } })
      : apiDelete<void>("/users/me"),
};
