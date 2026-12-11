// src/api/analyticsQueue.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, AppStateStatus } from "react-native";
import { apiPost } from "./client";
import { ApiError } from "./types";

/**
 * Durable, fire-and-forget queue for analytics events.
 *
 * - `enqueueAnalyticsEvent` is synchronous: the event gets its `eventId` and
 *   `clientTs` here (never regenerated, so retries are idempotent server-side),
 *   goes into memory at once and is persisted to AsyncStorage in the background.
 * - One flush at a time, oldest first, in chunks of 50 to `POST /events/batch`
 *   through the shared api client (so the x-client-* headers apply).
 * - Flushes 2 s after the last enqueue, at app start and when the app becomes
 *   active. Failures back off exponentially (2 s → 5 min) and keep the events.
 * - Nothing here ever throws to a caller.
 */

export type AnalyticsEventType =
  | "GAME_STARTED"
  | "ROUND_STARTED"
  | "ROUND_ENDED"
  | "GAME_FINISHED"
  | "GAME_ABANDONED"
  | "CHARACTER_SELECTED"
  | "ITEM_PURCHASED"
  | "PLAYER_SESSION_STARTED"
  | "UI_ACTION";

export type QueuedAnalyticsEvent = {
  eventId: string;
  type: AnalyticsEventType;
  userId?: string;
  payload: Record<string, unknown>;
};

type BatchResultStatus = "accepted" | "duplicate" | "invalid" | "error";
type BatchResponse = {
  results?: { eventId?: string; status?: BatchResultStatus }[];
};

const STORAGE_KEY = "analytics.queue.v1";
const QUEUE_CAP = 200;
const CHUNK_SIZE = 50;
const DEBOUNCE_MS = 2000;
const BACKOFF_MIN_MS = 2000;
const BACKOFF_MAX_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;

let queue: QueuedAnalyticsEvent[] = [];
let loadPromise: Promise<void> | null = null;
let flushing = false;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let backoffTimer: ReturnType<typeof setTimeout> | null = null;
let backoffMs = 0;
let backoffUntil = 0;
let persistChain: Promise<void> = Promise.resolve();
let persistQueued = false;
let started = false;

function makeEventId(type: AnalyticsEventType) {
  return `evt_${type.toLowerCase()}_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

function isQueuedEvent(v: unknown): v is QueuedAnalyticsEvent {
  if (!v || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.eventId === "string" &&
    typeof e.type === "string" &&
    !!e.payload &&
    typeof e.payload === "object"
  );
}

/** Over the cap: drop the oldest UI_ACTION first, then the oldest event. */
function enforceCap() {
  while (queue.length > QUEUE_CAP) {
    const uiIdx = queue.findIndex((e) => e.type === "UI_ACTION");
    queue.splice(uiIdx >= 0 ? uiIdx : 0, 1);
  }
}

function ensureLoaded(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      const stored = Array.isArray(parsed) ? parsed.filter(isQueuedEvent) : [];
      if (stored.length) {
        // Persisted events are older than anything enqueued in this session.
        const seen = new Set(stored.map((e) => e.eventId));
        queue = [...stored, ...queue.filter((e) => !seen.has(e.eventId))];
        enforceCap();
      }
    } catch (e) {
      if (__DEV__) console.warn("[analytics] queue load failed", e);
    }
  })();
  return loadPromise;
}

function persist() {
  if (persistQueued) return;
  persistQueued = true;
  persistChain = persistChain
    .then(() => ensureLoaded())
    .then(async () => {
      persistQueued = false;
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
    })
    .catch((e) => {
      persistQueued = false;
      if (__DEV__) console.warn("[analytics] queue persist failed", e);
    });
}

function removeIds(ids: Set<string>) {
  if (!ids.size) return;
  queue = queue.filter((e) => !ids.has(e.eventId));
  persist();
}

function scheduleFlush(delayMs: number) {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void flushAnalyticsQueue();
  }, delayMs);
}

function scheduleBackoff() {
  backoffMs = backoffMs
    ? Math.min(backoffMs * 2, BACKOFF_MAX_MS)
    : BACKOFF_MIN_MS;
  backoffUntil = Date.now() + backoffMs;
  if (backoffTimer) clearTimeout(backoffTimer);
  backoffTimer = setTimeout(() => {
    backoffTimer = null;
    void flushAnalyticsQueue();
  }, backoffMs);
}

function resetBackoff() {
  backoffMs = 0;
  backoffUntil = 0;
  if (backoffTimer) {
    clearTimeout(backoffTimer);
    backoffTimer = null;
  }
}

/**
 * Sends everything queued, oldest first. Single-flight: a call while a flush
 * runs is a no-op. `force` ignores the current backoff window (app start /
 * foreground) without resetting the backoff level.
 */
export async function flushAnalyticsQueue(opts: { force?: boolean } = {}) {
  try {
    if (flushing) return;
    if (!opts.force && Date.now() < backoffUntil) return;
    flushing = true;
    await ensureLoaded();
    while (queue.length) {
      const batch = queue.slice(0, CHUNK_SIZE);
      let res: BatchResponse | undefined;
      try {
        res = await apiPost<BatchResponse>(
          "/events/batch",
          { events: batch },
          { timeoutMs: REQUEST_TIMEOUT_MS },
        );
      } catch (e) {
        const status = e instanceof ApiError ? e.status : null;
        if (status === 400) {
          // The whole batch was rejected as malformed: retrying cannot help.
          if (__DEV__) console.warn("[analytics] batch rejected (400), dropped", batch.length);
          removeIds(new Set(batch.map((b) => b.eventId)));
          continue;
        }
        // 404 (backend not deployed yet), 429, 5xx, timeout, offline: keep.
        if (__DEV__) {
          console.log("[analytics] flush failed, backing off", status ?? (e as Error)?.message);
        }
        scheduleBackoff();
        return;
      }

      const results = Array.isArray(res?.results) ? res!.results! : null;
      if (!results) {
        scheduleBackoff();
        return;
      }
      const batchIds = new Set(batch.map((b) => b.eventId));
      const done = new Set<string>();
      for (const r of results) {
        if (!r || typeof r.eventId !== "string" || !batchIds.has(r.eventId)) continue;
        if (r.status === "accepted" || r.status === "duplicate" || r.status === "invalid") {
          done.add(r.eventId);
        }
      }
      removeIds(done);
      if (done.size < batch.length) {
        // Some events got "error" (or no result): keep them and retry later.
        scheduleBackoff();
        return;
      }
      resetBackoff();
    }
  } catch (e) {
    if (__DEV__) console.warn("[analytics] flush crashed", e);
  } finally {
    flushing = false;
  }
}

/**
 * Adds an event to the queue. Synchronous and never throws; the event is sent
 * by a later flush. `clientTs` (epoch ms) is added to the payload here.
 */
export function enqueueAnalyticsEvent(input: {
  type: AnalyticsEventType;
  userId?: string;
  payload: Record<string, unknown>;
}): QueuedAnalyticsEvent | null {
  try {
    const evt: QueuedAnalyticsEvent = {
      eventId: makeEventId(input.type),
      type: input.type,
      ...(input.userId ? { userId: input.userId } : {}),
      payload: { ...input.payload, clientTs: Date.now() },
    };
    queue.push(evt);
    enforceCap();
    persist();
    scheduleFlush(DEBOUNCE_MS);
    if (__DEV__) console.log(`[analytics] enqueue ${evt.type}`, JSON.stringify(evt));
    return evt;
  } catch (e) {
    if (__DEV__) console.warn("[analytics] enqueue failed", e);
    return null;
  }
}

/** Loads the persisted queue, flushes it and flushes again on every foreground. Idempotent. */
export function startAnalyticsQueue() {
  if (started) return;
  started = true;
  try {
    void ensureLoaded().then(() => flushAnalyticsQueue({ force: true }));
    AppState.addEventListener("change", (state: AppStateStatus) => {
      if (state === "active") void flushAnalyticsQueue({ force: true });
    });
  } catch (e) {
    if (__DEV__) console.warn("[analytics] queue start failed", e);
  }
}
