import * as SecureStore from "expo-secure-store";

const KEY_ACCESS = "whoisnot.auth.accessToken";
const KEY_REFRESH = "whoisnot.auth.refreshToken";
const KEY_EXPIRES = "whoisnot.auth.expiresAt";
const KEY_APPLE_NAME = "whoisnot.auth.pendingAppleName";

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

export type StoredSession = {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms when the access token stops being valid. */
  expiresAt: number;
};

export type PendingAppleName = { givenName?: string | null; familyName?: string | null };

let cached: StoredSession | null = null;
let loading: Promise<StoredSession | null> | null = null;

async function readSession(): Promise<StoredSession | null> {
  try {
    const [accessToken, refreshToken, expires] = await Promise.all([
      SecureStore.getItemAsync(KEY_ACCESS, OPTIONS),
      SecureStore.getItemAsync(KEY_REFRESH, OPTIONS),
      SecureStore.getItemAsync(KEY_EXPIRES, OPTIONS),
    ]);
    if (!accessToken || !refreshToken) return null;
    const expiresAt = Number(expires);
    return { accessToken, refreshToken, expiresAt: Number.isFinite(expiresAt) ? expiresAt : 0 };
  } catch {
    return null;
  }
}

/** Loads the stored session once; later calls are served from memory. Never throws. */
export function loadSession(): Promise<StoredSession | null> {
  if (cached) return Promise.resolve(cached);
  if (!loading) {
    loading = readSession().then((session) => {
      // A session saved while the read was running is newer than what was read.
      if (!cached) cached = session;
      loading = null;
      return cached;
    });
  }
  return loading;
}

export function getSessionSync(): StoredSession | null {
  return cached;
}

export async function saveSession(input: {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}): Promise<StoredSession> {
  const session: StoredSession = {
    accessToken: input.accessToken,
    refreshToken: input.refreshToken,
    expiresAt: Date.now() + Math.max(0, input.expiresIn) * 1000,
  };
  cached = session;
  try {
    await Promise.all([
      SecureStore.setItemAsync(KEY_ACCESS, session.accessToken, OPTIONS),
      SecureStore.setItemAsync(KEY_REFRESH, session.refreshToken, OPTIONS),
      SecureStore.setItemAsync(KEY_EXPIRES, String(session.expiresAt), OPTIONS),
    ]);
  } catch {
    // Kept in memory for this run; the next start falls back to a guest sign-in.
  }
  return session;
}

export async function clearSession(): Promise<void> {
  cached = null;
  try {
    await Promise.all([
      SecureStore.deleteItemAsync(KEY_ACCESS, OPTIONS),
      SecureStore.deleteItemAsync(KEY_REFRESH, OPTIONS),
      SecureStore.deleteItemAsync(KEY_EXPIRES, OPTIONS),
    ]);
  } catch {
    // Nothing more to clear.
  }
}

/** Apple sends the full name only on the first sign-in, so it waits here until the backend has it. */
export async function savePendingAppleName(name: PendingAppleName): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY_APPLE_NAME, JSON.stringify(name), OPTIONS);
  } catch {
    // Without it the backend simply falls back to a generated name.
  }
}

export async function loadPendingAppleName(): Promise<PendingAppleName | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY_APPLE_NAME, OPTIONS);
    return raw ? (JSON.parse(raw) as PendingAppleName) : null;
  } catch {
    return null;
  }
}

export async function clearPendingAppleName(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(KEY_APPLE_NAME, OPTIONS);
  } catch {
    // Already gone.
  }
}
