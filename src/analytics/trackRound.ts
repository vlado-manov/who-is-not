// src/analytics/trackRound.ts
import { trackRoundEnded, trackRoundStarted } from "../api/analytics";
import { getAnalyticsGameId, useGameStore } from "../store/useGameStore";
import { useAuthStore } from "../store/useUserStore";
import { getRunMetrics, recordRoundStarted } from "./runMetrics";
import { shouldTrackLifecycleNow } from "./trackRunStarted";

/** Round id for analytics and the lives key: `${runId}_round_${roundIndex}`. */
export function makeRoundId(roundIndex: number): string {
  const runId = getAnalyticsGameId(useGameStore.getState());
  return `${runId ?? "game_local"}_round_${roundIndex}`;
}

/**
 * ROUND_STARTED, read from the store — call it AFTER `startRound()` so the
 * question pick (type, bonus, base question id) is already in the store.
 */
export function trackRoundStartedFromStore(roundIndex: number) {
  try {
    if (!shouldTrackLifecycleNow()) return;
    const s = useGameStore.getState();
    const gameId = getAnalyticsGameId(s);
    if (!gameId) return;
    recordRoundStarted(gameId, roundIndex);
    const questionId = s.currentBaseQuestionId;
    const packSlug = questionId
      ? s.gameQuestions.find((q) => q.id === questionId)?.packSlug
      : undefined;
    const aliveCount = s.players.filter((p) => (s.lives[p.id] ?? 1) > 0).length;
    trackRoundStarted({
      gameId,
      roundId: s.currentRoundId ?? makeRoundId(roundIndex),
      mode: s.mode,
      roundIndex,
      userId: useAuthStore.getState().user.id,
      questionType: s.questionType,
      bonus: s.isBonusRound ?? false,
      questionId,
      packSlug,
      aliveCount,
    });
  } catch (e) {
    if (__DEV__) console.warn("trackRoundStartedFromStore failed", e);
  }
}

/** ROUND_ENDED with what the run metrics measured for this round. */
export function trackRoundEndedFromStore(input: {
  roundIndex: number;
  impostorCaught: boolean;
}) {
  try {
    if (!shouldTrackLifecycleNow()) return;
    const s = useGameStore.getState();
    const gameId = getAnalyticsGameId(s);
    if (!gameId) return;
    const r = getRunMetrics(gameId)?.rounds[input.roundIndex];
    trackRoundEnded({
      gameId,
      roundId: s.currentRoundId ?? makeRoundId(input.roundIndex),
      mode: s.mode,
      roundIndex: input.roundIndex,
      userId: useAuthStore.getState().user.id,
      impostorCaught: input.impostorCaught,
      discussionSkipped: r?.discussionSkipped,
      discussionUsedSec: r?.discussionUsedSec,
      voteMs: r?.voteMs,
    });
  } catch (e) {
    if (__DEV__) console.warn("trackRoundEndedFromStore failed", e);
  }
}
