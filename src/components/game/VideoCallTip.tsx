// src/components/game/VideoCallTip.tsx
import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";
import GameCoach from "./GameCoach";

/**
 * "Play on a video call" tutorial for online rooms: the same coach look as the
 * first-game guide (dimmed screen, big text, Next / Got it / Skip), text only.
 */
export default function VideoCallTip({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const steps = useMemo(
    () =>
      [1, 2].map((n) => ({
        title: t(`vct_${n}_title`),
        body: t(`vct_${n}_body`),
      })),
    [t],
  );
  return <GameCoach steps={steps} onDone={onClose} onSkip={onClose} />;
}
