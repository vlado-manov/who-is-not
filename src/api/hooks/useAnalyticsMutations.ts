import {
  trackCharacterSelected,
  trackGameFinished,
  trackGameStarted,
  trackRoundEnded,
  trackRoundStarted,
} from "../analytics";

/**
 * Thin sync wrappers kept for compatibility. Analytics events are queued
 * (`analyticsQueue.ts`), never awaited: `mutate` just enqueues.
 */
export function useTrackGameStartedMutation() {
  return { mutate: trackGameStarted };
}

export function useTrackRoundStartedMutation() {
  return { mutate: trackRoundStarted };
}

export function useTrackRoundEndedMutation() {
  return { mutate: trackRoundEnded };
}

export function useTrackGameFinishedMutation() {
  return { mutate: trackGameFinished };
}

export function useTrackCharacterSelectedMutation() {
  return { mutate: trackCharacterSelected };
}
