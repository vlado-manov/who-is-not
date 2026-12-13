// src/game/useVideoCallTip.ts
import { useCallback, useEffect, useState } from "react";
import { useAuthStore } from "../store/useUserStore";

/**
 * The "play on a video call" tip for online rooms (host lobby and guest
 * waiting room). Like the first-game guide it shows once on this device: after
 * "Got it" or "Skip" it is remembered and not shown again by itself, but the
 * info button reopens it any time. `ready` = the room exists.
 */
export function useVideoCallTip(ready: boolean) {
  const seen = useAuthStore((s) => !!s.settings.videoCallTipSeen);
  const updateSettings = useAuthStore((s) => s.updateSettings);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (ready && !seen) setOpen(true);
    // Only the first time the room is ready: closing must not reopen it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const close = useCallback(() => {
    setOpen(false);
    if (!seen) updateSettings({ videoCallTipSeen: true });
  }, [seen, updateSettings]);

  const reopen = useCallback(() => setOpen(true), []);
  return { visible: open, close, reopen };
}

/** Dev lab: forget that the tip was seen. */
export function resetVideoCallTip() {
  useAuthStore.getState().updateSettings({ videoCallTipSeen: false });
}
