import AsyncStorage from "@react-native-async-storage/async-storage";
import { voteFunFact, type FunFactVote } from "../api/questions";

const STORAGE_KEY = "whoisnot.funFactVotes.v1";

export type StoredFunFactVote = { vote: Exclude<FunFactVote, "none">; synced: boolean };
type VoteMap = Record<string, StoredFunFactVote>;

let cache: VoteMap | null = null;

async function readAll(): Promise<VoteMap> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    cache = parsed && typeof parsed === "object" ? (parsed as VoteMap) : {};
  } catch {
    cache = {};
  }
  return cache;
}

async function writeAll(map: VoteMap): Promise<void> {
  cache = map;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Local memory still holds the vote for this session.
  }
}

export async function getStoredFunFactVote(
  funFactId: string,
): Promise<StoredFunFactVote | null> {
  return (await readAll())[funFactId] ?? null;
}

/**
 * Remembers the device's vote and pushes it to the backend. Never throws:
 * on failure the entry stays unsynced and `flushFunFactVote` retries later.
 * Removed votes are sent as "none" and dropped locally once confirmed.
 */
export async function setFunFactVote(
  funFactId: string,
  vote: FunFactVote,
): Promise<void> {
  const map = { ...(await readAll()) };
  if (vote === "none") delete map[funFactId];
  else map[funFactId] = { vote, synced: false };
  await writeAll(map);
  await pushVote(funFactId, vote);
}

async function pushVote(funFactId: string, vote: FunFactVote): Promise<boolean> {
  try {
    await voteFunFact(funFactId, vote);
  } catch {
    return false;
  }
  if (vote === "none") return true;
  const map = await readAll();
  if (map[funFactId]?.vote === vote) {
    await writeAll({ ...map, [funFactId]: { vote, synced: true } });
  }
  return true;
}

/** Retries a vote that never reached the server (offline at tap time). */
export async function flushFunFactVote(funFactId: string): Promise<void> {
  const entry = (await readAll())[funFactId];
  if (entry && !entry.synced) await pushVote(funFactId, entry.vote);
}
