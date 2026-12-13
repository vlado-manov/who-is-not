/**
 * Dev-only: seed Zustand game state so Game stack screens render without a real session.
 * Uses LOCAL mode (no WebSocket) so flows are not blocked by multiplayer sync.
 * Hero: Silent Vanessa when available from the heroes store, else bundled id "1".
 */
import { useGameStore } from "../store/useGameStore";
import { useHeroesStore } from "../store/useHeroesStore";
import type { GameSettings } from "../store/useGameStore";
import type { IQuestion, QuestionTypeApi } from "../types/question";
import { DEV_PREVIEW_ROOM_CODE } from "./devOnlinePreview";

export const DEV_IDS = {
  local: "dev-local",
  p2: "dev-p2",
  p3: "dev-p3",
} as const;

const defaultSettings = (): GameSettings => ({
  discussionSeconds: 120,
  selectedPacks: ["main"],
  livesPerPlayer: 3,
});

export const DEV_STUB_QUESTIONS: IQuestion[] = [
  {
    id: "dev-q1",
    text: "Pick a snack nobody would admit they eat at midnight.",
    type: "pick",
    used: 0,
    isActive: true,
  },
  {
    id: "dev-q2",
    text: "Pick a snack nobody would admit they eat at midnight.",
    type: "pick",
    used: 0,
    isActive: true,
  },
];

function resolveVanessaId(): string {
  const heroes = useHeroesStore.getState().heroes;
  const v = heroes.find((h) => h.name === "Silent Vanessa");
  return v?.id ?? "1";
}

function resolveHeroId(slug: string, fallbackId: string): string {
  const heroes = useHeroesStore.getState().heroes;
  return heroes.find((h) => h.slug === slug)?.id ?? fallbackId;
}

/**
 * A pick from the lab's hero list as player fields: a skin plays as its hero
 * wearing that skin (the hero id is what is claimed / taken).
 */
function heroFields(id: string): { characterId: string; skinId?: string } {
  const parent = useHeroesStore
    .getState()
    .heroes.find((h) => (h.skins ?? []).some((s) => s.id === id));
  return parent ? { characterId: parent.id, skinId: id } : { characterId: id };
}

function resolveRandomHeroId(excludeId?: string): string {
  const heroes = useHeroesStore.getState().heroes;
  const pool = excludeId ? heroes.filter((h) => h.id !== excludeId) : heroes;
  if (pool.length === 0) return resolveVanessaId();
  return pool[Math.floor(Math.random() * pool.length)].id;
}

/**
 * The lab's three sample players: Kai (Mr. Good Time), George (Uncle Vape) and
 * Maria (Remote Susie). A hero that is not loaded falls back to `fallbackId`.
 */
function threePlayers(fallbackId: string) {
  return [
    {
      id: DEV_IDS.local,
      name: "Kai",
      characterId: resolveHeroId("mrgoodtime", fallbackId),
      connected: true,
      isHost: true,
    },
    {
      id: DEV_IDS.p2,
      name: "George",
      characterId: resolveHeroId("uncle-vape", fallbackId),
      connected: true,
    },
    {
      id: DEV_IDS.p3,
      name: "Maria",
      characterId: resolveHeroId("remote-susie", fallbackId),
      connected: true,
    },
  ];
}

/** Clears session and applies a LOCAL dev game with the three sample players. */
export function seedDevLabBase() {
  const vanessaId = resolveVanessaId();
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "answering",
    round: 0,
    players: threePlayers(vanessaId),
    takenCharacters: [vanessaId],
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    currentBaseQuestionId: "dev-q1",
    currentOddQuestionId: "dev-q2",
    oddOneId: DEV_IDS.p2,
    questionType: "pick",
    isBonusRound: false,
    questionNameTarget: null,
    impostorNameSubstitute: null,
    answers: {},
    votes: {},
    usedQuestionIds: ["dev-q1", "dev-q2"],
  });
  store.initLives();
}

export function seedQuestionScreen() {
  seedDevLabBase();
}

export function seedPassDeviceGameplay() {
  seedDevLabBase();
  useGameStore.getState().set({
    answers: {
      [DEV_IDS.local]: "Pizza",
    },
  });
}

/** Results — pick: answers must be player ids (who each player voted for). */
export function seedResultsScreen() {
  seedDevLabBase();
  useGameStore.getState().set({
    answers: {
      [DEV_IDS.local]: DEV_IDS.p2,
      [DEV_IDS.p2]: DEV_IDS.p3,
      [DEV_IDS.p3]: DEV_IDS.local,
    },
    phase: "discussion",
  });
}

export function seedVoteNow() {
  seedResultsScreen();
}

export function seedVoteScreen() {
  seedResultsScreen();
}

/** Online spectator: local player eliminated, watching answers phase. */
export function seedOnlineSpectatorQuestion() {
  const vanessaId = resolveVanessaId();
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "ONLINE",
    gameId: `dev_${Date.now()}`,
    roomCode: "DEV00",
    onlineRoomId: "dev-room",
    onlinePlayerId: DEV_IDS.local,
    onlineIsHost: false,
    onlineWsToken: "dev",
    phase: "answering",
    round: 1,
    players: threePlayers(vanessaId),
    takenCharacters: [vanessaId],
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    currentBaseQuestionId: "dev-q1",
    currentOddQuestionId: "dev-q2",
    oddOneId: DEV_IDS.p2,
    questionType: "pick",
    isBonusRound: false,
    questionNameTarget: null,
    impostorNameSubstitute: null,
    answers: {},
    votes: {},
    usedQuestionIds: ["dev-q1", "dev-q2"],
    lives: { [DEV_IDS.local]: 0, [DEV_IDS.p2]: 3, [DEV_IDS.p3]: 3 },
  });
}

/** Online spectator: local player eliminated, watching votes phase. */
export function seedOnlineSpectatorVote() {
  const vanessaId = resolveVanessaId();
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "ONLINE",
    gameId: `dev_${Date.now()}`,
    roomCode: "DEV00",
    onlineRoomId: "dev-room",
    onlinePlayerId: DEV_IDS.local,
    onlineIsHost: false,
    onlineWsToken: "dev",
    phase: "voting",
    round: 1,
    players: threePlayers(vanessaId),
    takenCharacters: [vanessaId],
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    currentBaseQuestionId: "dev-q1",
    currentOddQuestionId: "dev-q2",
    oddOneId: DEV_IDS.p2,
    questionType: "pick",
    isBonusRound: false,
    questionNameTarget: null,
    impostorNameSubstitute: null,
    answers: {
      [DEV_IDS.local]: "Pizza",
      [DEV_IDS.p2]: "Tacos",
      [DEV_IDS.p3]: "Sushi",
    },
    votes: {},
    usedQuestionIds: ["dev-q1", "dev-q2"],
    lives: { [DEV_IDS.local]: 0, [DEV_IDS.p2]: 3, [DEV_IDS.p3]: 3 },
  });
}

export function seedPreReveal() {
  seedResultsScreen();
}

export function seedRevealLose(heroId?: string) {
  const vanessaId = resolveVanessaId();
  const impostorId = heroId ?? resolveRandomHeroId(vanessaId);
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "reveal",
    round: 0,
    players: [
      { id: DEV_IDS.local, name: "Kai", characterId: resolveHeroId("mrgoodtime", vanessaId), connected: true, isHost: true },
      { id: DEV_IDS.p2,    name: "George", ...heroFields(impostorId), connected: true },
      { id: DEV_IDS.p3,    name: "Maria",   characterId: resolveHeroId("remote-susie", vanessaId), connected: true },
    ],
    takenCharacters: [vanessaId, heroFields(impostorId).characterId],
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    currentBaseQuestionId: "dev-q1",
    currentOddQuestionId: "dev-q2",
    oddOneId: DEV_IDS.p2,
    questionType: "pick",
    isBonusRound: false,
    questionNameTarget: null,
    impostorNameSubstitute: null,
    answers: {
      [DEV_IDS.local]: "A",
      [DEV_IDS.p2]: "B",
      [DEV_IDS.p3]: "C",
    },
    votes: {
      [DEV_IDS.local]: DEV_IDS.p2,
      [DEV_IDS.p3]: DEV_IDS.p2,
    },
    usedQuestionIds: ["dev-q1", "dev-q2"],
    currentRoundId: "dev_round_1",
  });
  store.initLives();
}

/** Impostor (p2) wins — voters did not catch them. */
export function seedRevealWin(heroId?: string) {
  const vanessaId = resolveVanessaId();
  const impostorId = heroId ?? resolveRandomHeroId(vanessaId);
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "reveal",
    round: 0,
    players: [
      { id: DEV_IDS.local, name: "Kai", characterId: resolveHeroId("mrgoodtime", vanessaId), connected: true, isHost: true },
      { id: DEV_IDS.p2,    name: "George", ...heroFields(impostorId), connected: true },
      { id: DEV_IDS.p3,    name: "Maria",   characterId: resolveHeroId("remote-susie", vanessaId), connected: true },
    ],
    takenCharacters: [vanessaId, heroFields(impostorId).characterId],
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    currentBaseQuestionId: "dev-q1",
    currentOddQuestionId: "dev-q2",
    oddOneId: DEV_IDS.p2,
    questionType: "pick",
    isBonusRound: false,
    questionNameTarget: null,
    impostorNameSubstitute: null,
    answers: {
      [DEV_IDS.local]: "A",
      [DEV_IDS.p2]: "B",
      [DEV_IDS.p3]: "C",
    },
    votes: {
      [DEV_IDS.local]: DEV_IDS.p3,
      [DEV_IDS.p3]: DEV_IDS.local,
    },
    usedQuestionIds: ["dev-q1", "dev-q2"],
    currentRoundId: "dev_round_win",
  });
  store.initLives();
}

/** @deprecated Use seedRevealLose */
export function seedReveal() {
  seedRevealLose();
}

/**
 * Lives reveal: impostor (p2) caught — only they lose a life.
 * LOCAL path so no WS; long animation plays through.
 */
export function seedLivesRevealScreen() {
  seedDevLabBase();
  useGameStore.getState().set({
    answers: {
      [DEV_IDS.local]: "x",
      [DEV_IDS.p2]: "y",
      [DEV_IDS.p3]: "z",
    },
    votes: {
      [DEV_IDS.local]: DEV_IDS.p2,
      [DEV_IDS.p3]: DEV_IDS.p2,
    },
    phase: "result",
    round: 0,
    currentRoundId: "dev_lr_1",
    lastAppliedLivesRoundKey: undefined,
  });
}

export function seedPlayerDeathContinue(heroId?: string) {
  const vanessaId = resolveVanessaId();
  const deadHeroId = heroId ?? resolveRandomHeroId(vanessaId);
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "answering",
    round: 0,
    players: [
      { id: DEV_IDS.local, name: "You",       characterId: vanessaId, connected: true, isHost: true },
      { id: DEV_IDS.p2,    name: "George", ...heroFields(deadHeroId), connected: true },
      { id: DEV_IDS.p3,    name: "Maria",   characterId: resolveHeroId("remote-susie", vanessaId), connected: true },
    ],
    takenCharacters: [vanessaId, heroFields(deadHeroId).characterId],
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    currentBaseQuestionId: "dev-q1",
    currentOddQuestionId: "dev-q2",
    oddOneId: DEV_IDS.p2,
    questionType: "pick",
    isBonusRound: false,
    questionNameTarget: null,
    impostorNameSubstitute: null,
    answers: {},
    votes: {},
    usedQuestionIds: ["dev-q1", "dev-q2"],
  });
  store.initLives();
}

/**
 * Demo: fires state changes after the death screen animation finishes (~5s).
 * The base offset of 6 000 ms ensures every event lands after the feed hook
 * has subscribed. Events are staggered at varying intervals so the feed
 * populates gradually, one line at a time.
 *
 * Timeline (ms from seed call):
 *   T+6 000  phase → voting        → "Players are voting"
 *   T+7 800  p3 loses life         → "Maria lost a life — 2 remaining"
 *   T+10 200 round 2 + new Q       → "Round 2" + question text
 *   T+11 900 phase → voting        → "Players are voting"
 *   T+13 700 p2 loses life         → "George lost a life — 1 remaining"
 *   T+16 300 round 3 + new Q       → "Round 3" + question text
 *   T+18 100 phase → voting        → "Players are voting"
 *   T+20 000 p3 loses life         → "Maria lost a life — 1 remaining"
 *   T+22 600 p2 eliminated         → "George was eliminated"
 *   T+25 000 round 4 + new Q       → "Round 4" + question text
 *   T+26 800 phase → voting        → "Players are voting"
 *   T+29 200 p3 eliminated         → "Maria was eliminated"
 */
export function seedPlayerDeathWatchDemo() {
  const vanessaId = resolveVanessaId();
  const randomId = resolveRandomHeroId(vanessaId);
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "answering",
    round: 1,
    players: [
      { id: DEV_IDS.local, name: "You",       characterId: randomId,  connected: true, isHost: true },
      { id: DEV_IDS.p2,    name: "George", characterId: resolveHeroId("uncle-vape", vanessaId), connected: true },
      { id: DEV_IDS.p3,    name: "Maria",   characterId: resolveHeroId("remote-susie", vanessaId), connected: true },
    ],
    takenCharacters: [vanessaId, randomId],
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    currentBaseQuestionId: "dev-q1",
    currentOddQuestionId: "dev-q2",
    oddOneId: DEV_IDS.p2,
    isBonusRound: false,
    questionType: "pick",
    lives: {
      [DEV_IDS.local]: 0,
      [DEV_IDS.p2]: 2,
      [DEV_IDS.p3]: 3,
    },
  });

  const s = useGameStore.getState;
  setTimeout(() => s().set({ phase: "voting" }),                                                       6_000);
  setTimeout(() => s().set({ lives: { [DEV_IDS.local]: 0, [DEV_IDS.p2]: 2, [DEV_IDS.p3]: 2 } }),    7_800);
  setTimeout(() => s().set({ round: 2, phase: "answering", currentBaseQuestionId: "dev-q2" }),        10_200);
  setTimeout(() => s().set({ phase: "voting" }),                                                       11_900);
  setTimeout(() => s().set({ lives: { [DEV_IDS.local]: 0, [DEV_IDS.p2]: 1, [DEV_IDS.p3]: 2 } }),    13_700);
  setTimeout(() => s().set({ round: 3, phase: "answering", currentBaseQuestionId: "dev-q1" }),        16_300);
  setTimeout(() => s().set({ phase: "voting" }),                                                       18_100);
  setTimeout(() => s().set({ lives: { [DEV_IDS.local]: 0, [DEV_IDS.p2]: 1, [DEV_IDS.p3]: 1 } }),    20_000);
  setTimeout(() => s().set({ lives: { [DEV_IDS.local]: 0, [DEV_IDS.p2]: 0, [DEV_IDS.p3]: 1 } }),    22_600);
  setTimeout(() => s().set({ round: 4, phase: "answering", currentBaseQuestionId: "dev-q2" }),        25_000);
  setTimeout(() => s().set({ phase: "voting" }),                                                       26_800);
  setTimeout(() => s().set({ lives: { [DEV_IDS.local]: 0, [DEV_IDS.p2]: 0, [DEV_IDS.p3]: 0 } }),    29_200);
}

export function seedWinnerCelebration(heroId?: string) {
  const vanessaId = resolveVanessaId();
  const winnerId = heroId ?? resolveRandomHeroId(vanessaId);
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "result",
    round: 5,
    players: [
      { id: DEV_IDS.local, name: "Kai", ...heroFields(winnerId),   connected: true, isHost: true },
      { id: DEV_IDS.p2,    name: "George", characterId: resolveHeroId("uncle-vape", vanessaId), connected: true },
      { id: DEV_IDS.p3,    name: "Maria",   characterId: resolveHeroId("remote-susie", vanessaId), connected: true },
    ],
    takenCharacters: [vanessaId, heroFields(winnerId).characterId],
    gameSettings: defaultSettings(),
    oddOneId: DEV_IDS.p2,
    votes: {
      [DEV_IDS.local]: DEV_IDS.p2,
      [DEV_IDS.p3]: DEV_IDS.p2,
    },
    lives: {
      [DEV_IDS.local]: 3,
      [DEV_IDS.p2]: 0,
      [DEV_IDS.p3]: 0,
    },
    gameQuestions: DEV_STUB_QUESTIONS,
  });
}

export function seedRoundScreen() {
  const vanessaId = resolveVanessaId();
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "lobby",
    round: 1,
    players: threePlayers(vanessaId),
    takenCharacters: [vanessaId],
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
  });
  store.initLives();
}

/** Results — бонус рунд with these heroes answering (any question type). */
export function seedResultsBonusWithHeroes(type: QuestionTypeApi, heroIds: string[]) {
  seedResultsScreenWithHeroes(type, heroIds);
  useGameStore.getState().set({ round: 3, isBonusRound: true });
}

/** Results — бонус рунд (без масов въпрос в UI). */
export function seedResultsBonusScreen() {
  seedDevLabBase();
  useGameStore.getState().set({
    answers: {
      [DEV_IDS.local]: DEV_IDS.p2,
      [DEV_IDS.p2]: DEV_IDS.p3,
      [DEV_IDS.p3]: DEV_IDS.local,
    },
    phase: "discussion",
    round: 3,
    isBonusRound: true,
    questionType: "pick",
  });
}

const QUESTION_COPY: Record<
  QuestionTypeApi,
  { base: string; odd: string }
> = {
  pick: {
    base: "Who is most likely to forget why they opened the fridge?",
    odd: "Who is most likely to adopt a raccoon?",
  },
  number: {
    base: "How many coffees do you need on Monday? (number)",
    odd: "How many unread notifications do you have? (number)",
  },
  rate: {
    base: "Rate your mood today (1–10).",
    odd: "Rate how ready you are for Monday (1–10).",
  },
  input: {
    base: "In one word: your weekend plan.",
    odd: "In one word: what you had for breakfast.",
  },
};

/** Two dev questions (base + odd) for a given API type — for Question / Results lab. */
export function makeDevQuestionsForType(type: QuestionTypeApi): IQuestion[] {
  const copy = QUESTION_COPY[type];
  const baseId = `dev-${type}-base`;
  const oddId = `dev-${type}-odd`;
  return [
    {
      id: baseId,
      text: copy.base,
      type,
      used: 0,
      isActive: true,
    },
    {
      id: oddId,
      text: copy.odd,
      type,
      used: 0,
      isActive: true,
    },
  ];
}

/** Same as seedDevLabBase but questions + questionType match `type` (pick / number / rate / input). */
export function seedDevLabBaseForQuestionType(type: QuestionTypeApi) {
  const vanessaId = resolveVanessaId();
  const qs = makeDevQuestionsForType(type);
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "answering",
    round: 0,
    players: threePlayers(vanessaId),
    takenCharacters: [vanessaId],
    gameSettings: defaultSettings(),
    gameQuestions: qs,
    currentBaseQuestionId: qs[0].id,
    currentOddQuestionId: qs[1].id,
    oddOneId: DEV_IDS.p2,
    questionType: type,
    isBonusRound: false,
    questionNameTarget: null,
    impostorNameSubstitute: null,
    answers: {},
    votes: {},
    usedQuestionIds: [qs[0].id, qs[1].id],
  });
  store.initLives();
}

export function seedQuestionScreenOfType(type: QuestionTypeApi) {
  seedDevLabBaseForQuestionType(type);
}

const DEV_NAMES = ["Kai", "George", "Maria", "Lina", "Niko", "Sara", "Toma", "Eva", "Boris", "Mila"];
const DEV_INPUT_ANSWERS = ["Sleep", "Party", "Coding", "Pizza", "Travel", "Gym", "Netflix", "Cats", "Karaoke", "Chess"];

/**
 * Results with the heroes chosen in the lab answering (in that order): one
 * player per hero or skin, the second one is the impostor, made-up answers.
 */
/** One lab player per picked hero or skin (the first one is you, the host). */
function playersFromHeroes(heroIds: string[]) {
  return heroIds.map((heroId, i) => ({
    id: i === 0 ? DEV_IDS.local : `dev-p${i + 1}`,
    name: DEV_NAMES[i % DEV_NAMES.length],
    ...heroFields(heroId),
    connected: true,
    ...(i === 0 ? { isHost: true } : {}),
  }));
}

export function seedResultsScreenWithHeroes(type: QuestionTypeApi, heroIds: string[]) {
  seedDevLabBaseForQuestionType(type);
  const players = playersFromHeroes(heroIds);
  const answerFor = (i: number): string => {
    if (type === "pick") return players[(i + 1) % players.length].id;
    if (type === "number") return String(Math.floor(Math.random() * 100) + 1);
    if (type === "rate") return String(Math.floor(Math.random() * 10) + 1);
    return DEV_INPUT_ANSWERS[i % DEV_INPUT_ANSWERS.length];
  };
  const store = useGameStore.getState();
  store.set({
    players,
    takenCharacters: players.map((p) => p.characterId),
    oddOneId: players[1]?.id ?? DEV_IDS.local,
    answers: players.reduce<Record<string, string>>((all, p, i) => {
      all[p.id] = answerFor(i);
      return all;
    }, {}),
    phase: "discussion",
  });
  store.initLives();
}

export function seedResultsScreenOfType(type: QuestionTypeApi) {
  seedDevLabBaseForQuestionType(type);
  const answers: Record<string, string> =
    type === "pick"
      ? {
          [DEV_IDS.local]: DEV_IDS.p2,
          [DEV_IDS.p2]: DEV_IDS.p3,
          [DEV_IDS.p3]: DEV_IDS.local,
        }
      : type === "number"
        ? {
            [DEV_IDS.local]: "42",
            [DEV_IDS.p2]: "7",
            [DEV_IDS.p3]: "100",
          }
        : type === "rate"
          ? {
              [DEV_IDS.local]: "8",
              [DEV_IDS.p2]: "3",
              [DEV_IDS.p3]: "6",
            }
          : {
              [DEV_IDS.local]: "Sleep",
              [DEV_IDS.p2]: "Party",
              [DEV_IDS.p3]: "Coding",
            };
  useGameStore.getState().set({
    answers,
    phase: "discussion",
  });
}

/**
 * Deathmatch entry point: 2 alive players remain (p3 eliminated), all ready
 * for the intro + stopwatch duel. Both alive players use Remote Susie so her
 * deathmatch_image is shown for both heroes in the intro animation.
 */
export function seedDeathMatchLocal(heroIds?: [string, string]) {
  const randomId1 = heroIds?.[0] ?? resolveRandomHeroId();
  const randomId2 = heroIds?.[1] ?? resolveRandomHeroId(randomId1);
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "result",
    round: 3,
    players: [
      { id: DEV_IDS.local, name: "You",       ...heroFields(randomId1), connected: true, isHost: true },
      { id: DEV_IDS.p2,    name: "George", ...heroFields(randomId2), connected: true },
      { id: DEV_IDS.p3,    name: "Maria",   ...heroFields(randomId1), connected: true },
    ],
    takenCharacters: [heroFields(randomId1).characterId, heroFields(randomId2).characterId],
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    oddOneId: DEV_IDS.p2,
    votes: {
      [DEV_IDS.local]: DEV_IDS.p2,
      [DEV_IDS.p3]: DEV_IDS.p2,
    },
    lives: {
      [DEV_IDS.local]: 2,
      [DEV_IDS.p2]: 1,
      [DEV_IDS.p3]: 0,
    },
    deathMatchWinnerIds: undefined,
  });
}

/** Online deathmatch — simulates each player on their own phone (You = host). */
export function seedDeathMatchOnline(heroIds?: [string, string]) {
  const randomId1 = heroIds?.[0] ?? resolveRandomHeroId();
  const randomId2 = heroIds?.[1] ?? resolveRandomHeroId(randomId1);
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "ONLINE",
    gameId: `dev_${Date.now()}`,
    roomCode: "DEV00",
    onlineRoomId: "dev-room",
    onlinePlayerId: DEV_IDS.local,
    onlineIsHost: true,
    onlineWsToken: "dev",
    onlineHostSecret: null,
    phase: "result",
    round: 3,
    players: [
      { id: DEV_IDS.local, name: "You",       ...heroFields(randomId1), connected: true, isHost: true },
      { id: DEV_IDS.p2,    name: "George", ...heroFields(randomId2), connected: true },
      { id: DEV_IDS.p3,    name: "Maria",   ...heroFields(randomId1), connected: true },
    ],
    takenCharacters: [heroFields(randomId1).characterId, heroFields(randomId2).characterId],
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    oddOneId: DEV_IDS.p2,
    votes: {
      [DEV_IDS.local]: DEV_IDS.p2,
      [DEV_IDS.p3]: DEV_IDS.p2,
    },
    lives: {
      [DEV_IDS.local]: 2,
      [DEV_IDS.p2]: 1,
      [DEV_IDS.p3]: 0,
    },
    deathMatchWinnerIds: undefined,
  });
}

/** Winner screen seeded with a single deathmatch winner (You). */
export function seedDeathMatchWinnerSingle(heroIds?: [string, string]) {
  const vanessaId = resolveVanessaId();
  const store = useGameStore.getState();
  store.reset();
  const players = threePlayers(vanessaId).map((pl, i) =>
    heroIds && i < 2 ? { ...pl, ...heroFields(heroIds[i]) } : pl,
  );
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "result",
    round: 3,
    players,
    takenCharacters: players.map((pl) => pl.characterId),
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    oddOneId: DEV_IDS.p2,
    lives: {
      [DEV_IDS.local]: 2,
      [DEV_IDS.p2]: 1,
      [DEV_IDS.p3]: 0,
    },
    deathMatchWinnerIds: [DEV_IDS.local],
  });
}

/** Winner screen seeded with a deathmatch tie (both alive players win). */
export function seedDeathMatchWinnerTie(heroIds?: [string, string]) {
  const vanessaId = resolveVanessaId();
  const store = useGameStore.getState();
  store.reset();
  const players = threePlayers(vanessaId).map((pl, i) =>
    heroIds && i < 2 ? { ...pl, ...heroFields(heroIds[i]) } : pl,
  );
  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "result",
    round: 3,
    players,
    takenCharacters: players.map((pl) => pl.characterId),
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    oddOneId: DEV_IDS.p2,
    lives: {
      [DEV_IDS.local]: 2,
      [DEV_IDS.p2]: 1,
      [DEV_IDS.p3]: 0,
    },
    deathMatchWinnerIds: [DEV_IDS.local, DEV_IDS.p2],
  });
}

/** Same store prep as PlayersNumber → Continue — local session, then navigate to HeroPicker. */
export function seedCreateGameHeroPickerFlow(playerCount = 5): void {
  const store = useGameStore.getState();
  store.reset();
  store.beginLocalGame(playerCount);
  store.startGameSession("LOCAL");
  /** `DevGameExitOverlay` only mounts for ids `dev_*` (see Game / Create stacks). */
  store.set({ gameId: `dev_${Date.now()}` });
}

/** How many hero buttons one lab group shows. */
const HERO_BUTTON_GROUP_SIZE = 10;

/**
 * Hero button groups for the lab, built from the heroes as they are now:
 * every hero followed by its outfits, ten per group (new heroes and skins
 * show up by themselves).
 */
export function heroButtonGroups(): { ids: string[]; names: string[] }[] {
  const entries = useHeroesStore
    .getState()
    .heroes.reduce<{ id: string; name: string }[]>(
      (all, hero) =>
        all.concat(
          { id: hero.id, name: hero.name },
          (hero.skins ?? []).map((skin) => ({ id: skin.id, name: `${hero.name} · ${skin.name}` })),
        ),
      [],
    );
  const groups: { ids: string[]; names: string[] }[] = [];
  for (let i = 0; i < entries.length; i += HERO_BUTTON_GROUP_SIZE) {
    const chunk = entries.slice(i, i + HERO_BUTTON_GROUP_SIZE);
    groups.push({ ids: chunk.map((e) => e.id), names: chunk.map((e) => e.name) });
  }
  return groups;
}

/**
 * Hero button styles on the vote screen for the given heroes / outfits.
 * "You" (Vanessa) votes at index 0, so every hero button is visible.
 */
export function seedHeroButtons(heroIds: string[]) {
  const store = useGameStore.getState();
  store.reset();

  const vanessaId = resolveVanessaId();
  const heroCandidates = heroIds.map((heroId, i) => ({
    id: `dev-hb-p${i + 1}`,
    name: DEV_NAMES[i % DEV_NAMES.length],
    ...heroFields(heroId),
  }));

  const localPlayer = { id: DEV_IDS.local, name: "You", characterId: vanessaId, connected: true, isHost: true };
  const players = [localPlayer, ...heroCandidates.map((p) => ({ ...p, connected: true }))];

  const answers: Record<string, string> = {};
  players.forEach((p) => { answers[p.id] = heroCandidates[0]?.id ?? DEV_IDS.local; });

  store.set({
    mode: "LOCAL",
    gameId: `dev_${Date.now()}`,
    phase: "discussion",
    round: 1,
    players,
    takenCharacters: players.map((p) => p.characterId),
    gameSettings: defaultSettings(),
    gameQuestions: DEV_STUB_QUESTIONS,
    currentBaseQuestionId: "dev-q1",
    currentOddQuestionId: "dev-q2",
    oddOneId: heroCandidates[1]?.id ?? DEV_IDS.local,
    questionType: "pick",
    isBonusRound: false,
    questionNameTarget: null,
    impostorNameSubstitute: null,
    answers,
    votes: {},
    usedQuestionIds: ["dev-q1", "dev-q2"],
  });
  store.initLives();
}

/** Sample base / impostor question pairs for the lab's "random" option. */
const DEV_RANDOM_QUESTIONS: Record<QuestionTypeApi, { base: string; odd: string }[]> = {
  pick: [
    {
      base: "Who is most likely to be late to their own wedding?",
      odd: "Who is most likely to arrive an hour early everywhere?",
    },
    {
      base: "Who would survive longest on a desert island?",
      odd: "Who would give up first on a camping trip?",
    },
    {
      base: "Who is most likely to become famous?",
      odd: "Who is most likely to go viral by accident?",
    },
  ],
  number: [
    {
      base: "How many hours of sleep do you need to feel human?",
      odd: "How many hours can you stay awake in a row?",
    },
    {
      base: "How many coffees do you drink on a bad day?",
      odd: "How many glasses of water do you drink a day?",
    },
  ],
  rate: [
    {
      base: "From 1 to 10, how good a liar are you?",
      odd: "From 1 to 10, how good a cook are you?",
    },
    {
      base: "From 1 to 10, how competitive are you?",
      odd: "From 1 to 10, how patient are you?",
    },
  ],
  input: [
    {
      base: "What would you do first if you won the lottery?",
      odd: "What would you do on your last day on Earth?",
    },
    {
      base: "What is your guilty pleasure?",
      odd: "What is your hidden talent?",
    },
  ],
};

export function getRandomDevQuestionPair(type: QuestionTypeApi) {
  const pairs = DEV_RANDOM_QUESTIONS[type];
  return pairs[Math.floor(Math.random() * pairs.length)];
}

/**
 * Lab: seeds the question screen of the given type with custom texts — `base`
 * is what everyone sees, `odd` what the impostor sees. With `asImpostor` the
 * local player is made the impostor, so the screen shows the `odd` question.
 */
export function seedQuestionScreenWithTexts(
  type: QuestionTypeApi,
  texts: { base: string; odd: string },
  asImpostor: boolean,
  /** The heroes (or skins) who answer, in order; the first one is you. */
  heroIds?: string[],
) {
  if (type === "pick") seedQuestionScreen();
  else seedQuestionScreenOfType(type);

  if (heroIds && heroIds.length >= 2) {
    const players = playersFromHeroes(heroIds);
    const store = useGameStore.getState();
    store.set({
      players,
      takenCharacters: players.map((p) => p.characterId),
      oddOneId: players[1].id,
    });
    store.initLives();
  }

  const state = useGameStore.getState();
  const baseId = state.currentBaseQuestionId;
  const oddId = state.currentOddQuestionId;
  state.set({
    gameQuestions: state.gameQuestions.map((q) =>
      q.id === baseId
        ? { ...q, text: texts.base }
        : q.id === oddId
          ? { ...q, text: texts.odd }
          : q,
    ),
    ...(asImpostor ? { oddOneId: DEV_IDS.local } : {}),
  });
}

/* ── Online / multiplayer previews (offline: no relay, no room API) ───────── */

/** Five fake players, the first one is you. */
function onlinePreviewPlayers(isHost: boolean) {
  const heroes = useHeroesStore.getState().heroes;
  const fallback = resolveVanessaId();
  const ids = Array.from({ length: 5 }, (_, i) => heroes[i]?.id ?? fallback);
  return playersFromHeroes(ids).map((p, i) => ({
    ...p,
    isHost: i === 0 ? isHost : i === 1 ? !isHost : false,
  }));
}

function seedOnlinePreviewBase(isHost: boolean) {
  const store = useGameStore.getState();
  store.reset();
  store.set({
    mode: "ONLINE",
    gameId: `dev_${Date.now()}`,
    roomCode: DEV_PREVIEW_ROOM_CODE,
    onlineRoomId: "dev-room",
    onlinePlayerId: DEV_IDS.local,
    onlineIsHost: isHost,
    onlineHostSecret: isHost ? "dev" : null,
    onlineWsToken: "dev",
    phase: "lobby",
    gameSettings: defaultSettings(),
  });
}

/** OnlineHost screen: room created, code shown, 4 players joined. */
export function seedOnlineHostPreview() {
  seedOnlinePreviewBase(true);
}

/** OnlineJoin screen: the guest waiting room (waiting for the host). */
export function seedOnlineGuestPreview() {
  seedOnlinePreviewBase(false);
}

/** Results in ONLINE mode (no chat: the discussion happens on a video call). */
export function seedOnlineResults() {
  const heroes = useHeroesStore.getState().heroes;
  const fallback = resolveVanessaId();
  const ids = Array.from({ length: 5 }, (_, i) => heroes[i]?.id ?? fallback);
  seedResultsScreenWithHeroes("pick", ids);
  useGameStore.getState().set({
    mode: "ONLINE",
    roomCode: DEV_PREVIEW_ROOM_CODE,
    onlineRoomId: "dev-room",
    onlinePlayerId: DEV_IDS.local,
    onlineIsHost: true,
    onlineWsToken: "dev",
    // Long enough that the discussion never ends (and never asks the relay) mid-check.
    gameSettings: { ...defaultSettings(), discussionSeconds: 3600 },
  });
}
