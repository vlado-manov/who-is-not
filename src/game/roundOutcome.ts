// src/game/roundOutcome.ts

/**
 * The one rule for who loses a life, used by the reveal, the lives screen and
 * the store: the impostor is caught (and loses a life) only when MORE THAN
 * HALF of the other players voted for them. Otherwise everyone else loses one.
 * The impostor's own vote never counts (it is only cast to blend in).
 */
export function countVotesForImpostor(
  votes: Record<string, string>,
  impostorId: string,
): number {
  return Object.entries(votes).filter(
    ([voterId, targetId]) => voterId !== impostorId && targetId === impostorId,
  ).length;
}

export function isImpostorCaught(
  votes: Record<string, string>,
  impostorId: string | undefined | null,
  playerCount: number,
): boolean {
  if (!impostorId) return false;
  const voters = Math.max(0, playerCount - 1);
  if (voters === 0) return false;
  return countVotesForImpostor(votes, impostorId) * 2 > voters;
}
