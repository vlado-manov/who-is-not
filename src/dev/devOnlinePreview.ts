/**
 * Dev-only helpers for the lab's "Online / multiplayer" previews.
 *
 * A preview is a seeded game-store session whose gameId starts with "dev_"
 * (real games use "game_..."), so the online screens can render offline: they
 * skip the room API, the relay and the polling. The fake state is cleared with
 * the store (the lab's "Exit lab" overlay and the lab rows reset it).
 */
import { CommonActions } from "@react-navigation/native";
import { useGameStore } from "../store/useGameStore";
import type { ChatLine } from "../components/discussion/FloatingChatDock";

export const DEV_PREVIEW_ROOM_CODE = "DEV42X";

/** True only for a lab-seeded session. Never true in a real game. */
export function isDevPreviewSession(): boolean {
  return useGameStore.getState().gameId?.startsWith("dev_") === true;
}

/** Whether the lab asked for the chat to start open (set by the seed, read once). */
let chatStartsOpen = false;
export function setDevChatStartsOpen(open: boolean) {
  chatStartsOpen = open;
}
export function devChatStartsOpen(): boolean {
  return isDevPreviewSession() && chatStartsOpen;
}

const FAKE_CHAT: { who: number; text: string }[] = [
  { who: 1, text: "Ok who wrote 'pizza'? Be honest." },
  { who: 2, text: "Not me, I put tacos 🌮" },
  { who: 3, text: "Suspicious. Very suspicious. 👀" },
  { who: 0, text: "Lol it was obviously Kai" },
  { who: 4, text: "I think George is the impostor, he answered too fast and too confidently and he never does that, he usually takes ages to type anything at all, so something is definitely off here 🤔🤔" },
  { who: 1, text: "Rude." },
  { who: 2, text: "Vote Maria, trust me 😈" },
  { who: 3, text: "ok ok ok 😂😂😂" },
];

/** ~8 fake messages from the preview players; player 0 is "you". */
export function devChatLines(
  players: { id: string; name: string }[],
): ChatLine[] {
  if (players.length === 0) return [];
  const base = Date.now() - FAKE_CHAT.length * 20_000;
  return FAKE_CHAT.map((m, i) => {
    const p = players[m.who % players.length];
    return {
      id: `dev-chat-${i}`,
      playerId: p.id,
      name: p.name,
      text: m.text,
      ts: base + i * 20_000,
      mine: m.who === 0,
    };
  });
}

/** Leaves a preview: clears the fake session and returns to the lab. */
export function exitDevPreview(navigation: {
  getParent: () => unknown;
  dispatch: (a: never) => void;
}) {
  useGameStore.getState().reset();
  const target = (navigation.getParent() ?? navigation) as {
    dispatch: (a: unknown) => void;
  };
  target.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [
        {
          name: "Onboarding",
          state: { routes: [{ name: "DevMultiplayerLab" }], index: 0 },
        },
      ],
    }),
  );
}
