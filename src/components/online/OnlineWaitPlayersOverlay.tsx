import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import { BlurView } from "expo-blur";
import { useTranslation } from "react-i18next";
import ImageBackgroundWithLoadGate from "../ImageBackgroundWithLoadGate";
import WarmBubblesOverlay from "../WarmBubblesOverlay";
import CamText from "../cam/CamText";
import { backgrounds } from "../../../assets/backgrounds";
import { TIKTOK_ACCENT, TT } from "../../constants/tiktokTheme";
import { createScaledStyles } from "../../utils/scale";

/** The loader's partner colour (TikTok cyan, as in the VS badge). */
const LOADER_CYAN = "#25F4EE";
const LOADER_DOT = 18;
const LOADER_SHIFT = 11;

type Props = {
  visible: boolean;
  messageKey?: string;
  /**
   * "fullscreen" — replaces the whole screen (bg023 + WarmBubbles). Use for eliminated spectators.
   * "popup"      — card only over a dim/blur backdrop on top of the current screen (default).
   */
  variant?: "fullscreen" | "popup";
};

/**
 * The TikTok loader in our colours: two dots side by side that keep swapping
 * places, one passing in front of the other.
 */
function SwapLoader() {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);

  const x = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-LOADER_SHIFT, LOADER_SHIFT, -LOADER_SHIFT] });
  const xBack = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [LOADER_SHIFT, -LOADER_SHIFT, LOADER_SHIFT] });
  // The orange one is in front on its way right, behind on its way back.
  const frontScale = t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [1, 1.18, 1, 0.82, 1] });
  const backScale = t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [1, 0.82, 1, 1.18, 1] });

  return (
    <View style={styles.loader}>
      <Animated.View style={[styles.loaderDot, { backgroundColor: LOADER_CYAN, transform: [{ translateX: xBack }, { scale: backScale }] }]} />
      <Animated.View style={[styles.loaderDot, { backgroundColor: TIKTOK_ACCENT, transform: [{ translateX: x }, { scale: frontScale }] }]} />
    </View>
  );
}

function WaitCard({ cardOpacity, cardScale, message, subtitle }: {
  cardOpacity: Animated.Value;
  cardScale: Animated.Value;
  message: string;
  subtitle: string;
}) {
  return (
    <Animated.View style={[styles.card, { opacity: cardOpacity, transform: [{ scale: cardScale }] }]}>
      <SwapLoader />
      <CamText variant="title" center style={styles.title}>
        {message}
      </CamText>
      <CamText variant="subtitle" center color={TT.text2}>
        {subtitle}
      </CamText>
    </Animated.View>
  );
}

export default function OnlineWaitPlayersOverlay({
  visible,
  messageKey = "online_wait_other_players",
  variant = "popup",
}: Props) {
  const { t } = useTranslation();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isTablet = windowWidth >= 768 && windowWidth > windowHeight;

  const cardScale   = useRef(new Animated.Value(0.85)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      Animated.timing(cardOpacity, { toValue: 0, duration: 150, useNativeDriver: true }).start();
      return;
    }
    cardScale.setValue(0.85);
    Animated.parallel([
      Animated.timing(cardOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.timing(cardScale,   { toValue: 1, duration: 340, easing: Easing.out(Easing.back(1.5)), useNativeDriver: true }),
    ]).start();
  }, [visible, cardOpacity, cardScale]);

  if (!visible) return null;

  const message  = t(messageKey);
  const subtitle = t("online_wait_subtitle");

  if (variant === "popup") {
    return (
      <View pointerEvents="auto" style={StyleSheet.absoluteFill}>
        <BlurView intensity={18} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, styles.dimOverlay]} />
        <View style={styles.centeredWrap}>
          <WaitCard cardOpacity={cardOpacity} cardScale={cardScale} message={message} subtitle={subtitle} />
        </View>
      </View>
    );
  }

  // fullscreen variant — own background with bg023 + WarmBubbles
  return (
    <ImageBackgroundWithLoadGate
      source={isTablet ? backgrounds.bg023t : backgrounds.bg023}
      style={StyleSheet.absoluteFill}
      resizeMode="cover"
      showChildrenWhileLoading
      noBlur
    >
      <WarmBubblesOverlay variant="intense" />
      <View pointerEvents="auto" style={styles.centeredWrap}>
        <WaitCard cardOpacity={cardOpacity} cardScale={cardScale} message={message} subtitle={subtitle} />
      </View>
    </ImageBackgroundWithLoadGate>
  );
}

const styles = createScaledStyles({
  dimOverlay: {
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  centeredWrap: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  // TikTok look: a dark translucent card, white text, grey subtitle.
  card: {
    width: "100%",
    maxWidth: 320,
    alignItems: "center",
    gap: 10,
    paddingVertical: 28,
    paddingHorizontal: 24,
    borderRadius: 16,
    backgroundColor: TT.surface,
    borderWidth: 1,
    borderColor: TT.line,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 16,
  },
  title: {
    marginTop: 8,
  },
  loader: {
    width: LOADER_DOT * 2 + LOADER_SHIFT * 2,
    height: LOADER_DOT + 8,
    alignItems: "center",
    justifyContent: "center",
  },
  loaderDot: {
    position: "absolute",
    width: LOADER_DOT,
    height: LOADER_DOT,
    borderRadius: LOADER_DOT / 2,
  },
});
