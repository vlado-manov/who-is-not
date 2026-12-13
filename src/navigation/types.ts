import type { NavigatorScreenParams } from "@react-navigation/native";

/** Game types that have their own first steps in the rulebook. */
export type RulesMode = "party" | "online" | "cam";

export type OnboardingStackParamList = {
  Welcome: { skipCurtain?: boolean } | undefined;
  Menu: undefined;
  MenuPlay: undefined;
  /** `donate`: run "Support the dev" as soon as the store opens (Profile's "Support the game"). */
  Store: { donate?: boolean } | undefined;
  Profile: undefined;
  Referral: undefined;
  /** The rulebook; `mode` picks the steps for the game type chosen on the menu. */
  Rules: { mode?: RulesMode } | undefined;
  Privacy: undefined;
  Terms: undefined;
  Support: undefined;
  /** __DEV__ only — open seeded Game screens without a real multiplayer session. */
  DevMultiplayerLab: undefined;
  /** __DEV__ only — button + background visual lab. */
  DevButtonLab: undefined;
  /** __DEV__ only — results screen layout prototype. */
  DevResultsPrototype: { type?: "pick" | "number" | "rate" | "input" } | undefined;
};

export type CreateGameStackParamList = {
  PlayersNumber: undefined;
  Name: { index: number };
  HeroPicker: { playerId?: string; index: number };
  PassDevice: { index: number };
  Lobby: undefined;
  /** Online: host creates room, share join code (API + WebSocket). */
  OnlineHost: undefined;
  /** Online: join with room code. */
  OnlineJoin: undefined;
};

export type GameStackParamList = {
  PassDeviceGameplay: { playerIndex: number };
  Question: { playerIndex: number };
  Results: undefined;
  VoteNow: { voterIndex: number };
  Vote: { voterIndex: number };
  PreReveal: undefined;
  Reveal: undefined;
  LivesReveal: undefined;
  /** Multiplayer elimination: the death cinematic, then the live feed of the rest of the game. */
  PlayerDeath: {
    variant: "continue";
    deadPlayerId: string;
  };
  Winner: undefined;
  DeathMatch: undefined;
  Round: undefined;
};

export type RootStackParamList = {
  Onboarding: NavigatorScreenParams<OnboardingStackParamList> | undefined;
  CreateGame: NavigatorScreenParams<CreateGameStackParamList> | undefined;
  Game: NavigatorScreenParams<GameStackParamList> | undefined;
  /** Cam Mode: local-only, single screen so the camera never remounts. */
  CamGame: undefined;
  /**
   * The store opened from game setup (premium sheet, locked hero): on top of
   * everything, so going back returns to the setup as it was.
   */
  StoreOverlay: undefined;
};
