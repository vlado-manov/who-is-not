import React from "react";
import { StyleProp, View, ViewStyle, useWindowDimensions } from "react-native";

import { useScale } from "../../utils/scale";

type Props = {
  children: React.ReactNode;
  /** Phone-size cap of the column: 480 by default, 640 when `wide`. */
  wide?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Centred, width-capped column so forms and lists do not stretch edge to edge
 * on tablets. On phones the cap is wider than the screen, so nothing changes.
 */
export default function ContentColumn({ children, wide = false, style }: Props) {
  const { s, sz } = useScale();
  const { width, height } = useWindowDimensions();
  // Tablets: up to ~88% of the width in portrait, 92% in landscape (capped by
  // sz(760)/sz(640 wide)); phones keep the sz(480)/sz(640) cap.
  const tabletMax =
    s > 1
      ? Math.min(width * (width > height ? 0.92 : 0.88), sz(wide ? 840 : 760))
      : null;
  return (
    <View
      style={[
        { alignSelf: "center", width: "100%", maxWidth: tabletMax ?? sz(wide ? 640 : 480) },
        style,
      ]}
    >
      {children}
    </View>
  );
}
