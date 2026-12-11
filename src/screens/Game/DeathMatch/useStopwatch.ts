// src/screens/Game/DeathMatch/useStopwatch.ts
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { DM_TIMING } from "./dm.constants";

/** Monotonic clock in ms (React Native provides `performance.now`). */
const clock = globalThis as { performance?: { now(): number } };
function nowMs(): number {
  return clock.performance ? clock.performance.now() : Date.now();
}

export type StopwatchStatus = "idle" | "running" | "stopped";

/**
 * One Start → Stop run. The time is the difference of two monotonic clock
 * readings taken as the first thing in the touch-down handlers, so it does not
 * depend on how often the screen redraws. `onStopped` is called once.
 */
export function useStopwatch(
  onStopped: (elapsedMs: number, auto: boolean) => void,
) {
  const [status, setStatus] = useState<StopwatchStatus>("idle");
  const startedAtRef = useRef<number | null>(null);
  /** Touch-down time of Start, from the touch event's own clock (see `touchTime`). */
  const startedTouchRef = useRef<number | null>(null);
  const stoppedRef = useRef(false);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onStoppedRef = useRef(onStopped);
  onStoppedRef.current = onStopped;

  /**
   * The result. When both Start and Stop came with a touch timestamp, the
   * difference of those (taken by the OS at touch-down, so a busy JS thread
   * can't shift it); otherwise the monotonic clock read in the handlers.
   */
  const finish = useCallback(
    (now: number, auto: boolean, touchAt?: number | null) => {
      const startedAt = startedAtRef.current;
      if (startedAt === null || stoppedRef.current) return;
      stoppedRef.current = true;
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
      setStatus("stopped");
      const startedTouch = startedTouchRef.current;
      const raw =
        !auto && touchAt != null && startedTouch != null && touchAt > startedTouch
          ? touchAt - startedTouch
          : now - startedAt;
      const elapsed = Math.min(DM_TIMING.maxRunMs, Math.round(raw));
      onStoppedRef.current(elapsed, auto);
    },
    [],
  );

  const start = useCallback(
    (touchAt?: number | null) => {
      const now = nowMs();
      if (startedAtRef.current !== null) return;
      startedAtRef.current = now;
      startedTouchRef.current = touchAt ?? null;
      setStatus("running");
      autoTimerRef.current = setTimeout(
        () => finish(now + DM_TIMING.maxRunMs, true),
        DM_TIMING.maxRunMs,
      );
    },
    [finish],
  );

  const stop = useCallback(
    (touchAt?: number | null) => {
      const now = nowMs();
      const startedAt = startedAtRef.current;
      if (startedAt === null) return;
      // Start turns into Stop under the same finger: ignore the double tap.
      if (now - startedAt < DM_TIMING.minRunMs) return;
      finish(now, false, touchAt);
    },
    [finish],
  );

  /**
   * One handler for the single Start/Stop button: reads the touch time first,
   * then starts or stops depending on the current state (no button swap under
   * the finger, so no touch is lost).
   */
  const press = useCallback(
    (e?: { nativeEvent?: { timestamp?: number } }) => {
      const ts = e?.nativeEvent?.timestamp;
      const touchAt = typeof ts === "number" && ts > 0 ? ts : null;
      if (startedAtRef.current === null) start(touchAt);
      else stop(touchAt);
    },
    [start, stop],
  );

  /** Time since Start, for the display only. */
  const getElapsedMs = useCallback(() => {
    const startedAt = startedAtRef.current;
    return startedAt === null ? 0 : nowMs() - startedAt;
  }, []);

  // Leaving the app mid-run ends the attempt there; pausing would be a cheat.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "background") finish(nowMs(), true);
    });
    return () => {
      sub.remove();
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
    };
  }, [finish]);

  return { status, start, stop, press, getElapsedMs };
}
