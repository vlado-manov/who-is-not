// src/components/store/MembershipOwnedCard.tsx
import { createScaledStyles } from "../../utils/scale";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTranslation } from "react-i18next";

import CustomText from "../common/CustomText";
import { ticketPath } from "./PremiumComponent";
import { Holo } from "./ExpertComponent";
import { PLAYER_LIMITS } from "../../game/playerLimits";
import { TIKTOK_ACCENT } from "../../constants/tiktokTheme";

const PAPER = "#FFF1CC";
const PAPER_EDGE = "#C99A45";
const INK = "#2B1247";
const CARD = "#0F0B16";
const DROP = 5;

type Props = {
  tier: "PREMIUM" | "EXPERT";
  lifetime: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Shown instead of the offer once you are a member, in the same objects the
 * store sells: Premium is the used ticket stub with an orange "active" stamp
 * across it; Maniac is the backstage pass, small, with its foil strip.
 * It slides in a little crooked, over the store picture.
 */
export default function MembershipOwnedCard({ tier, lifetime, style }: Props) {
  const enter = useRef(new Animated.Value(0)).current;
  const stamp = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.spring(enter, { toValue: 1, speed: 12, bounciness: 8, useNativeDriver: true }),
      Animated.timing(stamp, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2.2)), useNativeDriver: true }),
    ]).start();
  }, [enter, stamp]);

  const enterStyle = {
    opacity: enter,
    transform: [
      { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
      { rotate: tier === "EXPERT" ? "1.4deg" : "-2deg" },
    ],
  };

  return (
    <Animated.View style={[styles.outer, style, enterStyle]}>
      {tier === "EXPERT" ? (
        <ManiacOwned lifetime={lifetime} stamp={stamp} />
      ) : (
        <PremiumOwned stamp={stamp} />
      )}
    </Animated.View>
  );
}

function Stamp({ stamp, label, color }: { stamp: Animated.Value; label: string; color: string }) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.stamp,
        { borderColor: color },
        {
          opacity: stamp.interpolate({ inputRange: [0, 1], outputRange: [0, 0.95] }),
          transform: [
            { rotate: "-12deg" },
            { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [1.8, 1] }) },
          ],
        },
      ]}
    >
      <Text style={[styles.stampText, { color }]} maxFontSizeMultiplier={1}>
        {label}
      </Text>
    </Animated.View>
  );
}

function PremiumOwned({ stamp }: { stamp: Animated.Value }) {
  const { t } = useTranslation();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  return (
    <View
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (s && s.w === width && s.h === height ? s : { w: width, h: height }));
      }}
      style={styles.stub}
    >
      {size ? (
        <Svg width={size.w} height={size.h + DROP} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Path d={ticketPath(size.w, size.h, [size.h / 2])} fill={PAPER_EDGE} transform={`translate(0 ${DROP})`} />
          <Path d={ticketPath(size.w, size.h, [size.h / 2])} fill={PAPER} />
        </Svg>
      ) : null}
      <View style={styles.stubText}>
        <Text style={styles.stubKicker} maxFontSizeMultiplier={1.1}>
          {t("store_ticket_kicker")}
        </Text>
        <Text style={styles.stubName} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>
          {t("store_premium_name")}
        </Text>
        <CustomText style={styles.stubLine}>{t("store_owned_premium_line")}</CustomText>
      </View>
      <Stamp stamp={stamp} label={t("store_owned_active")} color={TIKTOK_ACCENT} />
    </View>
  );
}

function ManiacOwned({ lifetime, stamp }: { lifetime: boolean; stamp: Animated.Value }) {
  const { t } = useTranslation();
  const [first] = t("store_expert_title").split(" ");
  return (
    <View style={styles.pass}>
      <Holo style={styles.passFoil} />
      <View style={styles.passText}>
        <Text style={styles.passKicker} maxFontSizeMultiplier={1.1}>
          {t("store_pass_all_access")}
        </Text>
        <Text style={styles.passName} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>
          {first}
        </Text>
        <CustomText style={styles.passLine}>
          {t("store_owned_maniac_line", { count: PLAYER_LIMITS.online.maniac })}
        </CustomText>
      </View>
      <Stamp
        stamp={stamp}
        label={lifetime ? t("store_owned_forever") : t("store_owned_active")}
        color="#C49BFF"
      />
    </View>
  );
}

const styles = createScaledStyles({
  outer: { marginHorizontal: 28, marginBottom: 8 + DROP, zIndex: 2, elevation: 2 },
  stub: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 18,
    paddingLeft: 30,
    paddingRight: 20,
    minHeight: 112,
  },
  stubText: { flex: 1, paddingRight: 8 },
  stubKicker: {
    color: "rgba(43,18,71,0.6)",
    fontFamily: "Tektur-Bold",
    fontSize: 10,
    letterSpacing: 2.2,
    textTransform: "uppercase",
  },
  stubName: {
    color: INK,
    fontFamily: "SofiaSansExtraCondensed-Black",
    fontSize: 44,
    lineHeight: 46,
    textTransform: "uppercase",
  },
  stubLine: { color: INK, fontSize: 13, fontWeight: "700" },
  stamp: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 3,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
  },
  stampText: {
    fontFamily: "SofiaSansExtraCondensed-Black",
    fontSize: 19,
    lineHeight: 20,
    textAlign: "center",
    textTransform: "uppercase",
  },
  pass: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: CARD,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.14)",
    overflow: "hidden",
    paddingVertical: 18,
    paddingLeft: 30,
    paddingRight: 18,
    minHeight: 112,
    boxShadow: "0px 14px 28px rgba(0,0,0,0.5), 0px 0px 24px rgba(196,155,255,0.25)",
  },
  passFoil: { position: "absolute", left: 0, top: 0, bottom: 0, width: 12 },
  passText: { flex: 1, paddingRight: 8 },
  passKicker: {
    color: "rgba(255,255,255,0.5)",
    fontFamily: "Tektur-Bold",
    fontSize: 10,
    letterSpacing: 2.2,
    textTransform: "uppercase",
  },
  passName: {
    color: "#FFFFFF",
    fontFamily: "SofiaSansExtraCondensed-Black",
    fontSize: 48,
    lineHeight: 50,
    textTransform: "uppercase",
  },
  passLine: { color: "#E4D4FF", fontSize: 13, fontWeight: "700" },
});
