import { useWindowDimensions } from "react-native";

import { useScale } from "../../utils/scale";

const PAD_H = 20;
const MAX_W = 380;

/** Width of GameSettings-style plate modals (full width minus padding, capped). */
export function usePlateModalCardWidth() {
  const { width } = useWindowDimensions();
  const { sz } = useScale();
  return Math.min(width - sz(PAD_H) * 2, sz(MAX_W));
}
