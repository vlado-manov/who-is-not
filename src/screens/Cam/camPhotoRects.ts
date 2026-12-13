// src/screens/Cam/camPhotoRects.ts
import { CAM_LAYOUT } from "./cam.constants";
import type { CamRect } from "./cam.types";

type Frame = { width: number; height: number };

/** Screen rectangles the captured photos fly between. */
export function getCamPhotoRects(frame: Frame, bottomInset: number) {
  // Landscape iPad: a wide frame makes the thumbnail short, so it is bigger there.
  const landscapeTablet =
    Math.min(frame.width, frame.height) >= 768 && frame.width > frame.height;
  const thumbWidth = CAM_LAYOUT.keepsakeThumbWidth * (landscapeTablet ? 1.8 : 1);
  const thumbHeight = thumbWidth * (frame.height / frame.width);

  const fullFrame: CamRect = {
    x: 0,
    y: 0,
    width: frame.width,
    height: frame.height,
  };
  const keepsake: CamRect = {
    x: frame.width - thumbWidth - CAM_LAYOUT.keepsakeRight,
    y: frame.height - bottomInset - thumbHeight - CAM_LAYOUT.keepsakeBottom,
    width: thumbWidth,
    height: thumbHeight,
  };

  return { fullFrame, keepsake };
}
