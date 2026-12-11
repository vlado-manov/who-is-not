// src/game/useFirstGameGuide.ts
import { create } from "zustand";
import { useAuthStore } from "../store/useUserStore";
import { useGameStore } from "../store/useGameStore";

/** The three moments of the first-game guide, in the order they come. */
export type GuideStep = "question" | "results" | "vote";

/** Dev lab: show the guide even on a device that has finished a game. In memory only. */
export const useGuidePreview = create<{ forced: boolean; setForced: (v: boolean) => void }>((set) => ({
  forced: false,
  setForced: (forced) => set({ forced }),
}));

/** Forget the guide's progress so it can be watched again (dev lab). */
export function resetFirstGameGuide() {
  useAuthStore.getState().updateSettings({ guideSeen: [], guideSkipped: false, guideSkippedBy: [] });
  useGuidePreview.getState().setForced(true);
}

/**
 * The first-game guide on this device: round 1, before any game was finished
 * here. Each moment shows once; party and online get slightly different words.
 * `ready` is the screen's own condition (e.g. its content has laid out).
 *
 * `who`: on one shared phone the question and vote moments are shown to every
 * player (keyed by player), and "Skip" stops only that player's moments. The
 * shared results moment shows while at least one player has not skipped.
 * Online the phone is one player's, so "Skip" stops the whole guide there.
 */
export function useFirstGameGuide(step: GuideStep, ready = true, who?: string) {
  const settings = useAuthStore((s) => s.settings);
  const updateSettings = useAuthStore((s) => s.updateSettings);
  const mode = useGameStore((s) => s.mode);
  const round = useGameStore((s) => s.round);
  const players = useGameStore((s) => s.players);
  const forced = useGuidePreview((s) => s.forced);
  const seen = settings.guideSeen ?? [];
  const skippedBy = settings.guideSkippedBy ?? [];
  const online = mode === "ONLINE";
  const key = who ? `${step}:${who}` : step;

  const skipped =
    !!settings.guideSkipped ||
    skippedBy.includes("*") ||
    (who
      ? skippedBy.includes(who)
      : !online &&
        (skippedBy.includes(step) || players.every((p) => skippedBy.includes(p.id))));

  const visible =
    ready &&
    (round ?? 0) === 0 &&
    (forced || !settings.hasCompletedAnyGame) &&
    !skipped &&
    !seen.includes(key);

  return {
    visible,
    online,
    done: () => {
      updateSettings({ guideSeen: [...seen.filter((s) => s !== key), key] });
    },
    skip: () => {
      const mark = online ? "*" : who ?? step;
      updateSettings({ guideSkippedBy: [...skippedBy.filter((s) => s !== mark), mark] });
    },
  };
}
