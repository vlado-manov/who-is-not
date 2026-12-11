import { enqueueAnalyticsEvent, AnalyticsEventType } from "./analyticsQueue";

export type GameMode = "LOCAL" | "ONLINE";
/** PARTY = pass & play, CAM = Cam Mode (LOCAL), ONLINE = multiplayer. */
export type GameVariant = "PARTY" | "CAM" | "ONLINE";
export type ContentLanguage = "en" | "bg" | "fr" | "es";
export type AnalyticsTier = "free" | "premium";
export type ReplayKind = "same_players" | "new_heroes";
export type QuestionKind = "pick" | "rate" | "number" | "input";
export type GameEndReason =
  | "last_standing"
  | "deathmatch"
  | "co_winners"
  | "cam_lives";
export type DeathMatchSummary = {
  played: boolean;
  format?: "single" | "bestOf3";
  visibility?: "visible" | "blind";
  /** Rounds played, tie replays included. */
  rounds?: number;
  /** Rounds replayed because both were equally far from the target. */
  replays?: number;
};
export type AbandonSource = "explicit" | "checkpoint";
export type UiActionName =
  | "guide_skipped"
  | "discussion_skip_vote"
  | "screen_refresh"
  | "locked_option_tapped"
  | "play_again_tapped";

const MAX_STRING = 64;
const MAX_ARRAY = 32;

/**
 * Drops undefined / null fields and clamps strings and arrays to the server
 * limits (≤64 chars, ≤32 items). One level of nested objects is cleaned too.
 */
function clean(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined || v === null) continue;
    if (typeof v === "string") out[k] = v.slice(0, MAX_STRING);
    else if (Array.isArray(v)) {
      out[k] = v
        .filter((x) => x !== undefined && x !== null)
        .slice(0, MAX_ARRAY)
        .map((x) => (typeof x === "string" ? x.slice(0, MAX_STRING) : x));
    } else if (typeof v === "object") out[k] = clean(v as Record<string, unknown>);
    else if (typeof v === "number" && !Number.isFinite(v)) continue;
    else out[k] = v;
  }
  return out;
}

function variantOf(mode: GameMode, variant?: GameVariant): GameVariant {
  if (variant) return variant;
  return mode === "ONLINE" ? "ONLINE" : "PARTY";
}

/** Queues an event; never throws, never returns a network promise. */
function trackEvent(type: AnalyticsEventType, userId: string | undefined, payload: Record<string, unknown>) {
  enqueueAnalyticsEvent({ type, userId, payload: clean(payload) });
}

export function trackGameStarted(input: {
  gameId: string;
  mode: GameMode;
  variant?: GameVariant;
  playersCount: number;
  /** UI language. */
  language?: string;
  /** Language the questions were fetched in. */
  contentLanguage?: ContentLanguage;
  userId?: string;
  packs?: string[];
  livesPerPlayer?: number;
  discussionSeconds?: number;
  firstGame?: boolean;
  tier?: AnalyticsTier;
  runIndex?: number;
  replayOf?: string;
  replayKind?: ReplayKind;
  roomId?: string;
  camTypes?: string[];
}): void {
  trackEvent("GAME_STARTED", input.userId, {
    gameId: input.gameId,
    mode: input.mode,
    variant: variantOf(input.mode, input.variant),
    playersCount: input.playersCount,
    language: input.language,
    contentLanguage: input.contentLanguage,
    packs: input.packs && input.packs.length ? input.packs : undefined,
    livesPerPlayer: input.livesPerPlayer,
    discussionSeconds: input.discussionSeconds,
    firstGame: input.firstGame,
    tier: input.tier,
    runIndex: input.runIndex,
    replayOf: input.replayOf,
    replayKind: input.replayKind,
    roomId: input.roomId,
    camTypes: input.camTypes && input.camTypes.length ? input.camTypes : undefined,
  });
}

export function trackRoundStarted(input: {
  gameId: string;
  roundId: string;
  mode: GameMode;
  variant?: GameVariant;
  roundIndex: number;
  userId?: string;
  questionType?: QuestionKind;
  bonus?: boolean;
  /** Base question id — never the text. */
  questionId?: string;
  packSlug?: string;
  aliveCount?: number;
}): void {
  trackEvent("ROUND_STARTED", input.userId, {
    gameId: input.gameId,
    roundId: input.roundId,
    mode: input.mode,
    variant: variantOf(input.mode, input.variant),
    roundIndex: input.roundIndex,
    questionType: input.questionType,
    bonus: input.bonus,
    questionId: input.questionId,
    packSlug: input.packSlug,
    aliveCount: input.aliveCount,
  });
}

export function trackRoundEnded(input: {
  gameId: string;
  roundId: string;
  mode: GameMode;
  variant?: GameVariant;
  roundIndex: number;
  userId?: string;
  impostorCaught?: boolean;
  discussionSkipped?: boolean;
  discussionUsedSec?: number;
  voteMs?: number;
}): void {
  trackEvent("ROUND_ENDED", input.userId, {
    gameId: input.gameId,
    roundId: input.roundId,
    mode: input.mode,
    variant: variantOf(input.mode, input.variant),
    roundIndex: input.roundIndex,
    impostorCaught: input.impostorCaught,
    discussionSkipped: input.discussionSkipped,
    discussionUsedSec: input.discussionUsedSec,
    voteMs: input.voteMs,
  });
}

export function trackGameFinished(input: {
  gameId: string;
  mode: GameMode;
  variant?: GameVariant;
  userId?: string;
  roundsPlayed?: number;
  durationMs?: number;
  endReason?: GameEndReason;
  winnerCharacterIds?: string[];
  winnerSkinIds?: string[];
  deathMatch?: DeathMatchSummary;
  playersLeft?: number;
}): void {
  trackEvent("GAME_FINISHED", input.userId, {
    gameId: input.gameId,
    mode: input.mode,
    variant: variantOf(input.mode, input.variant),
    roundsPlayed: input.roundsPlayed,
    durationMs: input.durationMs,
    endReason: input.endReason,
    winnerCharacterIds: input.winnerCharacterIds,
    winnerSkinIds: input.winnerSkinIds,
    deathMatch: input.deathMatch,
    playersLeft: input.playersLeft,
  });
}

/** Not emitted yet (G2c): kept here so the tracker can use it later. */
export function trackGameAbandoned(input: {
  gameId: string;
  mode: GameMode;
  variant?: GameVariant;
  source: AbandonSource;
  phase?: string;
  roundIndex?: number;
  reason?: string;
  elapsedMs?: number;
  playersCount?: number;
  playersLeft?: number;
  userId?: string;
}): void {
  trackEvent("GAME_ABANDONED", input.userId, {
    gameId: input.gameId,
    mode: input.mode,
    variant: variantOf(input.mode, input.variant),
    source: input.source,
    phase: input.phase,
    roundIndex: input.roundIndex,
    reason: input.reason,
    elapsedMs: input.elapsedMs,
    playersCount: input.playersCount,
    playersLeft: input.playersLeft,
  });
}

/** Not emitted yet: low-priority UI signal (dropped first when the queue is full). */
export function trackUiAction(input: {
  action: UiActionName;
  gameId?: string;
  screen?: string;
  kind?: string;
  id?: string;
  userId?: string;
}): void {
  trackEvent("UI_ACTION", input.userId, {
    action: input.action,
    gameId: input.gameId,
    screen: input.screen,
    kind: input.kind,
    id: input.id,
  });
}

export function trackCharacterSelected(input: {
  gameId: string;
  characterId: string;
  mode: GameMode;
  variant?: GameVariant;
  playerId?: string;
  userId?: string;
  skinId?: string;
  /** 1-based order of this pick in the game. */
  pickOrder?: number;
  premium?: boolean;
}): void {
  trackEvent("CHARACTER_SELECTED", input.userId, {
    gameId: input.gameId,
    characterId: input.characterId,
    mode: input.mode,
    variant: variantOf(input.mode, input.variant),
    playerId: input.playerId,
    skinId: input.skinId,
    pickOrder: input.pickOrder,
    premium: input.premium,
  });
}

export function trackItemPurchased(input: {
  playerId: string;
  itemType: string;
  itemId: string;
  price: number;
  currency: string;
  quantity?: number;
  userId?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  enqueueAnalyticsEvent({
    type: "ITEM_PURCHASED",
    userId: input.userId,
    payload: {
      playerId: input.playerId,
      itemType: input.itemType,
      itemId: input.itemId,
      price: input.price,
      currency: input.currency,
      quantity: input.quantity ?? 1,
      ...(input.metadata ? { metadata: input.metadata } : {}),
    },
  });
  // Queued, not sent: resolved at once so older `.catch()` callers keep working.
  return Promise.resolve();
}

export function trackPlayerSessionStarted(input: {
  userId?: string;
  source?: string;
  step?: string;
  mode?: GameMode;
  language?: string;
  playersCount?: number;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  enqueueAnalyticsEvent({
    type: "PLAYER_SESSION_STARTED",
    userId: input.userId,
    payload: {
      source: input.source ?? "APP",
      step: input.step ?? "unknown",
      ...(input.mode ? { mode: input.mode } : {}),
      ...(input.language ? { language: input.language } : {}),
      ...(typeof input.playersCount === "number"
        ? { playersCount: input.playersCount }
        : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
    },
  });
  // Queued, not sent: resolved at once so older `.catch()` callers keep working.
  return Promise.resolve();
}
