import React from "react";
import { ScrollView, StyleProp, View, ViewStyle, useWindowDimensions } from "react-native";

import { useScale } from "../../utils/scale";

type Props = {
  /** Prompt side: question plate, hero / player images, context. */
  left: React.ReactNode;
  /** Answer side: choices, vote grid, input, action buttons. */
  right: React.ReactNode;
  /**
   * Force one mode. Default: side by side only on a landscape tablet (short
   * side >= 768 and width > height), stacked on phones and portrait tablets.
   * Reads the live window size, so it follows rotation.
   */
  enabled?: boolean;
  /** Pane flex weights (default 1 / 1.1, roughly 47 / 53). */
  leftFlex?: number;
  rightFlex?: number;
  /** Gap between the panes (phone-size px, scaled). Default 24. */
  gap?: number;
  /** Max width of the whole split as a share of the window (default 0.92). */
  maxWidthShare?: number;
  style?: StyleProp<ViewStyle>;
  /**
   * Landscape only: the split fills its parent's height, `left` stays fixed
   * (vertically centred) and only `right` scrolls. The parent must give the
   * split a height (e.g. flex: 1 in a non-scrolling container).
   */
  scrollRight?: boolean;
  /** Padding inside the scrolling right pane (top / bottom). */
  rightContentStyle?: StyleProp<ViewStyle>;
};

/**
 * Two-pane layout for "prompt + choices" screens.
 *
 * Phones (and any non-tablet window): renders `left` then `right` as a bare
 * fragment, so the parent's tree and styles are exactly what they were before
 * and phones look identical.
 *
 * Landscape tablets: a centred row, max 92% of the window width, with `left` and `right`
 * panes side by side, each vertically centred.
 */
export default function TabletSplit({
  left,
  right,
  enabled,
  leftFlex = 1,
  rightFlex = 1.1,
  gap = 24,
  maxWidthShare = 0.92,
  style,
  scrollRight = false,
  rightContentStyle,
}: Props) {
  const { width, height } = useWindowDimensions();
  const { sz } = useScale();
  const on = enabled ?? (Math.min(width, height) >= 768 && width > height);

  if (!on) {
    return (
      <>
        {left}
        {right}
      </>
    );
  }

  if (scrollRight) {
    return (
      <View
        style={[
          {
            flex: 1,
            flexDirection: "row",
            alignItems: "stretch",
            alignSelf: "center",
            width: "100%",
            maxWidth: width * maxWidthShare,
            gap: sz(gap),
          },
          style,
        ]}
      >
        <View style={{ flex: leftFlex, justifyContent: "center" }}>{left}</View>
        <ScrollView
          style={{ flex: rightFlex, minHeight: 0 }}
          contentContainerStyle={[
            { flexGrow: 1, justifyContent: "center" },
            rightContentStyle,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {right}
        </ScrollView>
      </View>
    );
  }

  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          alignSelf: "center",
          width: "100%",
          maxWidth: width * maxWidthShare,
          gap: sz(gap),
        },
        style,
      ]}
    >
      <View style={{ flex: leftFlex, justifyContent: "center" }}>{left}</View>
      <View style={{ flex: rightFlex, justifyContent: "center" }}>{right}</View>
    </View>
  );
}
