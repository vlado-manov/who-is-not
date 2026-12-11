import { setApiRefreshHandler } from "../api/client";
import { ApiError } from "../api/types";
import { deleteMyAccount } from "../api/users";
import { useAuthStore } from "../store/useUserStore";
import { authApi, type AuthProof, type AuthResult } from "./authApi";
import {
  clearSession,
  getSessionSync,
  loadSession,
  saveSession,
} from "./secureSession";

/** The access token is renewed this long before it expires. */
const EXPIRY_MARGIN_MS = 30_000;

let syncInFlight: Promise<void> | null = null;
let refreshInFlight: Promise<string | null> | null = null;

async function adopt(result: AuthResult): Promise<void> {
  await saveSession(result);
  useAuthStore.getState().applyUserSelf(result.user);
}

function isDefinitiveRejection(e: unknown): boolean {
  return e instanceof ApiError && e.status !== null && e.status >= 400 && e.status < 500 && e.status !== 429;
}

/** Leaves the dead session and becomes a fresh guest; an unreachable server leaves a local guest. */
async function dropToGuest(): Promise<void> {
  await clearSession();
  try {
    await adopt(await authApi.guest());
  } catch {
    useAuthStore.getState().resetToLocalGuest();
  }
}

async function doRefresh(refreshToken: string): Promise<string | null> {
  try {
    const result = await authApi.refresh(refreshToken);
    await adopt(result);
    return result.accessToken;
  } catch (e) {
    // Offline or a server hiccup keeps the session for the next try.
    if (isDefinitiveRejection(e)) await dropToGuest();
    return null;
  }
}

/**
 * One refresh at a time for every caller. `rejectedToken` is the token that was
 * just refused: if the session already holds a newer one, that one is returned.
 */
export function refreshAccessToken(rejectedToken: string | null): Promise<string | null> {
  const current = getSessionSync();
  if (!current) return Promise.resolve(null);
  if (rejectedToken && current.accessToken !== rejectedToken) {
    return Promise.resolve(current.accessToken);
  }
  if (!refreshInFlight) {
    const run = doRefresh(current.refreshToken);
    const clear = () => {
      refreshInFlight = null;
    };
    run.then(clear, clear);
    refreshInFlight = run;
  }
  return refreshInFlight;
}

async function acquireGuest(): Promise<void> {
  const { user } = useAuthStore.getState();
  if (user.isGuest && user.id && user.storeAccountToken) {
    try {
      await adopt(await authApi.claimGuest(user.id, user.storeAccountToken));
      return;
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) throw e;
    }
  }
  await adopt(await authApi.guest());
}

async function runSync(): Promise<void> {
  if (useAuthStore.getState().user.provider === "local") return;
  try {
    const session = await loadSession();
    if (!session) {
      await acquireGuest();
      return;
    }
    if (session.expiresAt - EXPIRY_MARGIN_MS <= Date.now()) {
      const token = await refreshAccessToken(session.accessToken);
      if (!token) return;
    }
    useAuthStore.getState().applyUserSelf(await authApi.me());
  } catch {
    // Offline or server trouble: the cached user keeps working.
  }
}

/**
 * Brings the stored user in line with the server: restores the session, or
 * claims the pre-accounts guest, or creates a guest. Never throws, so pass and
 * play never waits on it.
 */
export function syncSession(): Promise<void> {
  if (!syncInFlight) {
    const run = runSync();
    const clear = () => {
      syncInFlight = null;
    };
    run.then(clear, clear);
    syncInFlight = run;
  }
  return syncInFlight;
}

/** The proof that ties the current guest's purchases to the account being signed into. */
async function currentProof(): Promise<AuthProof> {
  await syncSession();
  const session = getSessionSync();
  let bearer = session?.accessToken ?? null;
  if (session && session.expiresAt - EXPIRY_MARGIN_MS <= Date.now()) {
    bearer = await refreshAccessToken(session.accessToken);
  }
  return {
    bearer,
    storeAccountToken: bearer ? null : useAuthStore.getState().user.storeAccountToken,
  };
}

/** Runs a provider sign-in call with the guest proof and adopts the account it returns. */
export async function completeSignIn(
  call: (proof: AuthProof) => Promise<AuthResult>,
): Promise<void> {
  await adopt(await call(await currentProof()));
}

/** Ends the session on this device and continues as a new guest. */
export async function signOutToGuest(): Promise<void> {
  const session = await loadSession();
  if (session) void authApi.logout(session.refreshToken).catch(() => {});
  await dropToGuest();
}

/** Deletes the account on the server (when there is one) and continues as a new guest. */
export async function deleteAccountAndReset(appleAuthorizationCode?: string | null): Promise<void> {
  const session = await loadSession();
  const { user } = useAuthStore.getState();
  if (session) await authApi.deleteMe(appleAuthorizationCode);
  else if (user.storeAccountToken) await deleteMyAccount(user.storeAccountToken);
  await dropToGuest();
}

setApiRefreshHandler(refreshAccessToken);
