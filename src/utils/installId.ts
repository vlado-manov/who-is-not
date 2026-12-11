import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";

/**
 * A random identifier for this installation of the app, used only for
 * anonymous usage statistics (e.g. how many devices play each day).
 *
 * It is a random UUID created on first launch and stored in AsyncStorage, so
 * it is reset when the app is reinstalled. It is NOT an advertising id, IDFV or
 * Android ID.
 */
const STORAGE_KEY = "whoisnot.installId.v1";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let cachedId: string | null = null;
let initPromise: Promise<string> | null = null;

function newId(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    // Fallback only if the native module is unavailable.
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
  }
}

async function loadOrCreate(): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (stored && UUID_RE.test(stored)) {
      cachedId = stored;
      return stored;
    }
  } catch {
    // Storage read failed: fall through and use a session-only id.
  }
  const id = newId();
  cachedId = id;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Storage write failed: keep the in-memory id for this session.
  }
  return id;
}

/** Reads (or creates and saves) the install id. Safe to call many times; never throws. */
export function initInstallId(): Promise<string> {
  if (cachedId) return Promise.resolve(cachedId);
  if (!initPromise) {
    initPromise = loadOrCreate().catch(() => {
      if (!cachedId) cachedId = newId();
      return cachedId;
    });
  }
  return initPromise;
}

/** The install id if it is already loaded, otherwise null. */
export function getInstallIdSync(): string | null {
  return cachedId;
}

/** The in-flight initInstallId() promise, if one was started and has not finished. */
export function pendingInstallId(): Promise<string> | null {
  return cachedId ? null : initPromise;
}
