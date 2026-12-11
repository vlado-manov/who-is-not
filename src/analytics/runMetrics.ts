// src/analytics/runMetrics.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ContentLanguage, DeathMatchSummary } from "../api/analytics";

/**
 * In-memory measurements for the current run (one game or one rematch), keyed
 * by the analytics run id. Screens record what they see (discussion skip, vote
 * end, DeathMatch summary…); ROUND_ENDED / GAME_FINISHED read it back. Holds no
 * names and no answers.
 */

type RoundMetrics = {
  discussionSkipped?: boolean;
  discussionUsedSec?: number;
  discussionEndedAt?: number;
  voteMs?: number;
};

type RunMetrics = {
  runId: string;
  startedAt?: number;
  lastRoundIndex?: number;
  playersLeft: number;
  /** Who left (deduped; never sent — only the count is). */
  leftIds: Set<string>;
  deathMatch?: DeathMatchSummary;
  rounds: Record<number, RoundMetrics>;
};

let current: RunMetrics | null = null;
let lastContentLanguage: ContentLanguage | undefined;
let pendingNewHeroesReplay: { replayOf: string; at: number } | null = null;
const PENDING_REPLAY_TTL_MS = 15 * 60 * 1000;

function metricsFor(runId: string): RunMetrics {
  if (!current || current.runId !== runId) {
    current = { runId, playersLeft: 0, leftIds: new Set(), rounds: {} };
  }
  return current;
}

function roundFor(runId: string, roundIndex: number): RoundMetrics {
  const m = metricsFor(runId);
  if (!m.rounds[roundIndex]) m.rounds[roundIndex] = {};
  return m.rounds[roundIndex];
}

export function beginRunMetrics(runId: string, contentLanguage?: ContentLanguage) {
  current = {
    runId,
    startedAt: Date.now(),
    playersLeft: 0,
    leftIds: new Set(),
    rounds: {},
  };
  if (contentLanguage) lastContentLanguage = contentLanguage;
}

export function getRunMetrics(runId: string): RunMetrics | null {
  return current && current.runId === runId ? current : null;
}

/** Content language of the last started run (a rematch reuses its questions). */
export function getLastContentLanguage(): ContentLanguage | undefined {
  return lastContentLanguage;
}

export function recordRoundStarted(runId: string, roundIndex: number) {
  metricsFor(runId).lastRoundIndex = roundIndex;
}

export function recordDiscussionEnded(
  runId: string,
  roundIndex: number,
  data: { skipped: boolean; usedSec: number },
) {
  const r = roundFor(runId, roundIndex);
  if (r.discussionEndedAt != null) return;
  r.discussionSkipped = data.skipped;
  r.discussionUsedSec = Math.max(0, Math.round(data.usedSec));
  r.discussionEndedAt = Date.now();
}

/** Voting is over (the reveal reel starts): time since the discussion ended. */
export function recordVoteEnded(runId: string, roundIndex: number) {
  const r = roundFor(runId, roundIndex);
  if (r.voteMs != null || r.discussionEndedAt == null) return;
  r.voteMs = Math.max(0, Date.now() - r.discussionEndedAt);
}

export function recordDeathMatch(runId: string, summary: DeathMatchSummary) {
  metricsFor(runId).deathMatch = summary;
}

export function recordPlayerLeft(runId: string, playerId: string) {
  const m = metricsFor(runId);
  if (m.leftIds.has(playerId)) return;
  m.leftIds.add(playerId);
  m.playersLeft = m.leftIds.size;
}

/** "New heroes" after a game: the next new game replays this one. */
export function setPendingNewHeroesReplay(replayOf: string | undefined) {
  pendingNewHeroesReplay = replayOf ? { replayOf, at: Date.now() } : null;
}

export function consumePendingNewHeroesReplay(): string | undefined {
  const p = pendingNewHeroesReplay;
  pendingNewHeroesReplay = null;
  if (!p || Date.now() - p.at > PENDING_REPLAY_TTL_MS) return undefined;
  return p.replayOf;
}

/* ── First game on this device ─────────────────────────────────────────── */

const FIRST_GAME_KEY = "analytics.firstGameStarted";
/** null = not read yet. */
let firstGameStarted: boolean | null = null;

export function loadFirstGameFlag() {
  AsyncStorage.getItem(FIRST_GAME_KEY)
    .then((v) => {
      if (firstGameStarted !== true) firstGameStarted = v === "1";
    })
    .catch(() => {});
}

/** Whether a game was already started on this device (null while unknown). */
export function hasStartedAGame(): boolean | null {
  return firstGameStarted;
}

export function markFirstGameStarted() {
  if (firstGameStarted === true) return;
  firstGameStarted = true;
  AsyncStorage.setItem(FIRST_GAME_KEY, "1").catch(() => {});
}
