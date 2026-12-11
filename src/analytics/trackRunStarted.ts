// src/analytics/trackRunStarted.ts
import {
  ContentLanguage,
  ReplayKind,
  AnalyticsTier,
  trackGameStarted,
} from "../api/analytics";
import i18n, { normalizeLanguage } from "../i18n";
import { getAnalyticsGameId, useGameStore } from "../store/useGameStore";
import { useAuthStore } from "../store/useUserStore";
import {
  beginRunMetrics,
  consumePendingNewHeroesReplay,
  getLastContentLanguage,
  hasStartedAGame,
  markFirstGameStarted,
} from "./runMetrics";

/**
 * "premium" when the player owns any paid unlock as the server knows it
 * (membership tier or a bought hero / product). Demo unlocks do not count.
 */
export function getAnalyticsTier(): AnalyticsTier {
  const user = useAuthStore.getState().user;
  const serverTier = user.premiumTier ?? (user.isPremium ? "PREMIUM" : "NONE");
  if (serverTier !== "NONE") return "premium";
  if ((user.purchasedCharacterIds?.length ?? 0) > 0) return "premium";
  if ((user.purchasedProductIds?.length ?? 0) > 0) return "premium";
  return "free";
}

/** Analytics lifecycle events come from the local device or the online host only. */
export function shouldTrackLifecycleNow(): boolean {
  const s = useGameStore.getState();
  return s.mode !== "ONLINE" || s.onlineIsHost === true;
}

/**
 * GAME_STARTED for the current run, built from the game store. Used by the
 * hero picker / lobby (new game) and by the Winner screen (rematch). Starts
 * the run's client-side clock for GAME_FINISHED.durationMs.
 */
export function trackRunStarted(
  opts: {
    /** Language the questions were fetched in. A rematch reuses the last one. */
    contentLanguage?: string;
    packs?: string[];
    replayKind?: ReplayKind;
  } = {},
) {
  try {
    if (!shouldTrackLifecycleNow()) return;
    const s = useGameStore.getState();
    const gameId = getAnalyticsGameId(s);
    if (!gameId) return;

    const contentLanguage: ContentLanguage =
      (normalizeLanguage(opts.contentLanguage) as ContentLanguage | null) ??
      (s.analyticsRunIndex > 0 ? getLastContentLanguage() : undefined) ??
      (normalizeLanguage(s.onlineSessionLanguage ?? i18n.language) as ContentLanguage | null) ??
      "en";
    beginRunMetrics(gameId, contentLanguage);

    let replayOf = s.analyticsReplayOf;
    let replayKind: ReplayKind | undefined = replayOf
      ? opts.replayKind ?? "same_players"
      : undefined;
    if (!replayOf && s.analyticsRunIndex === 0) {
      const pending = consumePendingNewHeroesReplay();
      if (pending) {
        replayOf = pending;
        replayKind = "new_heroes";
      }
    }

    const started = hasStartedAGame();
    const hasCompletedAnyGame =
      useAuthStore.getState().settings?.hasCompletedAnyGame === true;
    const firstGame =
      started === null ? undefined : !started && !hasCompletedAnyGame;

    const packs = (opts.packs ?? s.gameSettings?.selectedPacks ?? ["main"]).slice(0, 5);

    trackGameStarted({
      gameId,
      mode: s.mode,
      playersCount: Math.max(s.targetPlayersCount ?? s.players.length ?? 1, 1),
      language: i18n.language,
      contentLanguage,
      userId: useAuthStore.getState().user.id,
      packs,
      livesPerPlayer: s.gameSettings?.livesPerPlayer,
      discussionSeconds: s.gameSettings?.discussionSeconds,
      firstGame,
      tier: getAnalyticsTier(),
      runIndex: s.analyticsRunIndex ?? 0,
      replayOf,
      replayKind,
      roomId: s.mode === "ONLINE" ? s.onlineRoomId : undefined,
    });
    markFirstGameStarted();
  } catch (e) {
    if (__DEV__) console.warn("trackRunStarted failed", e);
  }
}
