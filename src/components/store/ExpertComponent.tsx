// src/components/store/ExpertComponent.tsx
import { createScaledStyles } from "../../utils/scale";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";

import CustomText from "../common/CustomText";
import { PLAYER_LIMITS } from "../../game/playerLimits";
import { TIER_PLANS, tierPlanCents, type TierPlan } from "../../services/iapConstants";
import { useLocalizedPrice } from "../../hooks/useLocalizedPrice";
import { TIKTOK_ACCENT, TIKTOK_ACCENT_PRESSED } from "../../constants/tiktokTheme";
import SubscriptionDisclosure from "./SubscriptionDisclosure";

type Props = {
  onSelect: (plan: Extract<TierPlan, "expert_monthly" | "expert_lifetime">) => void;
  loading?: boolean;
  /** The legal lines under the card (the store shows them once at the bottom instead). */
  showDisclosure?: boolean;
};

const HOLO = ["#8EF6FF", "#C49BFF", "#FF9AD5", "#FFE38A", "#8EF6FF"] as const;
const CARD = "#0F0B16";
/** One rainbow repeat; the track holds two and slides by one. */
const HOLO_W = 360;
/** Fixed bar widths so the barcode looks the same on every render. */
const BARS = [3, 1, 2, 1, 4, 1, 1, 3, 2, 1, 1, 4, 2, 1, 3, 1, 2, 2, 1, 4, 1, 3, 1, 1, 2, 3, 1, 2];

/** A foil strip whose rainbow slides sideways forever. */
export function Holo({ style, children }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(slide, { toValue: 1, duration: 4200, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [slide]);
  return (
    <View style={[styles.holo, style]}>
      <Animated.View
        style={[
          styles.holoTrack,
          { transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, -HOLO_W] }) }] },
        ]}
      >
        <LinearGradient colors={HOLO} start={{ x: 0, y: 0.3 }} end={{ x: 1, y: 0.7 }} style={styles.holoHalf} />
        <LinearGradient colors={HOLO} start={{ x: 0, y: 0.3 }} end={{ x: 1, y: 0.7 }} style={styles.holoHalf} />
      </Animated.View>
      {children}
    </View>
  );
}

/** A plan's store price (fallback: our own price). */
function usePlanPrice(plan: TierPlan): string {
  const fallback = tierPlanCents(plan);
  return useLocalizedPrice(TIER_PLANS[plan].sku, fallback.cents, fallback.currency);
}

/**
 * Maniac Package (the Expert tier) as a backstage pass hanging on a lanyard:
 * black card, holographic "all access" foil, numbered perks like a badge and
 * a barcode. It swings a little so the eye lands on it.
 */
export default function ExpertComponent({ onSelect, loading, showDisclosure = true }: Props) {
  const { t } = useTranslation();
  const monthly = usePlanPrice("expert_monthly");
  const forever = usePlanPrice("expert_lifetime");
  const swing = useRef(new Animated.Value(0)).current;
  const [cardPressed, setCardPressed] = useState(false);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(swing, { toValue: 1, duration: 1900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(swing, { toValue: -1, duration: 1900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [swing]);

  // "Maniac Package" → big "MANIAC" with a small "PACKAGE" under it.
  const [first, ...rest] = t("store_expert_title").split(" ");
  const perks = [
    t("store_expert_heroes"),
    t("store_expert_online", { count: PLAYER_LIMITS.online.maniac }),
    t("store_expert_everything"),
  ];

  return (
    <>
    <Animated.View
      style={[
        styles.outer,
        { transform: [{ rotate: swing.interpolate({ inputRange: [-1, 1], outputRange: ["-1.6deg", "1.6deg"] }) }] },
      ]}
    >
      {/* Lanyard and clip */}
      <View pointerEvents="none" style={styles.lanyard}>
        <LinearGradient
          colors={["rgba(241,147,32,0)", TIKTOK_ACCENT]}
          style={styles.strap}
        >
          <Text style={styles.strapText} maxFontSizeMultiplier={1}>
            {"WHOISNOT  ·  WHOISNOT"}
          </Text>
        </LinearGradient>
        <LinearGradient colors={["#F4F4F6", "#9A9AA6", "#D8D8DE"]} style={styles.clip} />
      </View>

      {/* The whole pass buys the monthly plan; the foil strip says so. */}
      <Pressable
        onPress={() => onSelect("expert_monthly")}
        onPressIn={() => setCardPressed(true)}
        onPressOut={() => setCardPressed(false)}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={t("store_expert_cta")}
        style={styles.card}
      >
        <View style={styles.slot} />

        <Holo style={styles.access}>
          <Text style={styles.accessText} maxFontSizeMultiplier={1}>
            {t("store_pass_all_access")}
          </Text>
        </Holo>

        <Text style={styles.kicker} maxFontSizeMultiplier={1.1}>
          {t("store_pass_kicker")}
        </Text>
        <Text style={styles.name} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>
          {first}
        </Text>
        {rest.length > 0 ? (
          <Text style={styles.nameSub} maxFontSizeMultiplier={1.1}>
            {rest.join(" ")}
          </Text>
        ) : null}

        <View style={styles.perks}>
          {perks.map((text, i) => (
            <View key={i} style={styles.perk}>
              <Text style={styles.perkNo} maxFontSizeMultiplier={1}>
                {String(i + 1).padStart(2, "0")}
              </Text>
              <CustomText style={styles.perkText}>{text}</CustomText>
            </View>
          ))}
        </View>

        <View style={styles.barcodeRow}>
          <View>
            <View style={styles.barcode}>
              {BARS.map((w, i) => (
                <View key={i} style={[styles.bar, { width: w, opacity: i % 2 === 0 ? 0.85 : 0 }]} />
              ))}
            </View>
            <Text style={styles.serial} maxFontSizeMultiplier={1}>
              {`№ 00${PLAYER_LIMITS.online.maniac}`}
            </Text>
          </View>
          {/* One payment instead: a quiet pill next to the barcode. */}
          <Pressable
            accessibilityRole="button"
            onPress={() => onSelect("expert_lifetime")}
            disabled={loading}
            hitSlop={8}
            style={({ pressed }) => [styles.foreverPill, pressed && { opacity: 0.7 }]}
          >
            <CustomText style={styles.foreverText} numberOfLines={1}>
              {t("store_expert_forever_pill", {
                price: forever,
              })}
            </CustomText>
          </Pressable>
        </View>

        {/* The foil strip along the bottom edge is the buy action. */}
        <Holo style={[styles.band, cardPressed && styles.bandPressed]}>
          <View style={styles.bandPrice}>
            <Text style={styles.bandAmount} maxFontSizeMultiplier={1.1}>
              {monthly}
            </Text>
            <CustomText style={styles.bandPeriod}>{t("store_premium_price_period")}</CustomText>
          </View>
          <View style={styles.bandAction}>
            <CustomText style={styles.bandText} numberOfLines={1}>
              {loading ? "..." : t("store_expert_cta")}
            </CustomText>
            <View style={styles.bandArrow}>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </View>
          </View>
        </Holo>
      </Pressable>
    </Animated.View>
    {showDisclosure ? (
      <SubscriptionDisclosure
        plans={[
          { name: t("store_expert_title"), price: monthly },
          { name: t("store_expert_title"), price: forever, lifetime: true },
        ]}
        style={styles.disclosure}
      />
    ) : null}
    </>
  );
}

const styles = createScaledStyles({
  disclosure: { marginHorizontal: 22, marginBottom: 8 },
  outer: {
    marginHorizontal: 22,
    marginTop: 64,
    marginBottom: 8,
    transformOrigin: "50% -48px",
  },
  lanyard: {
    position: "absolute",
    top: -56,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  strap: {
    width: 30,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  strapText: {
    color: "rgba(255,255,255,0.8)",
    fontFamily: "Tektur-Bold",
    fontSize: 7,
    letterSpacing: 1.2,
    width: 120,
    textAlign: "center",
    transform: [{ rotate: "90deg" }],
  },
  clip: {
    width: 44,
    height: 14,
    borderRadius: 4,
    marginTop: -2,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.25)",
  },
  card: {
    backgroundColor: CARD,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.14)",
    paddingTop: 18,
    paddingHorizontal: 20,
    paddingBottom: 16,
    overflow: "hidden",
    boxShadow: "0px 18px 36px rgba(0,0,0,0.55), 0px 0px 28px rgba(196,155,255,0.25)",
  },
  slot: {
    alignSelf: "center",
    width: 58,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#000",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    marginBottom: 16,
  },
  holo: { overflow: "hidden", justifyContent: "center" },
  holoTrack: { position: "absolute", top: 0, bottom: 0, left: 0, width: HOLO_W * 2, flexDirection: "row" },
  holoHalf: { width: HOLO_W },
  access: {
    alignSelf: "flex-start",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  accessText: {
    color: CARD,
    fontFamily: "Tektur-Black",
    fontSize: 12,
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  kicker: {
    color: "rgba(255,255,255,0.5)",
    fontFamily: "Tektur-Bold",
    fontSize: 11,
    letterSpacing: 2.4,
    textTransform: "uppercase",
    marginTop: 14,
  },
  name: {
    color: "#FFFFFF",
    fontFamily: "SofiaSansExtraCondensed-Black",
    fontSize: 84,
    lineHeight: 84,
    textTransform: "uppercase",
    marginTop: 2,
  },
  nameSub: {
    color: "#C49BFF",
    fontFamily: "Tektur-Bold",
    fontSize: 15,
    letterSpacing: 7,
    textTransform: "uppercase",
    marginTop: -4,
  },
  perks: {
    marginTop: 18,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
  },
  perk: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.1)",
  },
  perkNo: {
    color: TIKTOK_ACCENT,
    fontFamily: "Tektur-Bold",
    fontSize: 13,
    marginTop: 2,
  },
  perkText: { flex: 1, color: "#F2ECFF", fontSize: 14, fontWeight: "600", lineHeight: 19 },
  foreverPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: "rgba(196,155,255,0.55)",
  },
  foreverText: { color: "#E4D4FF", fontSize: 13, fontWeight: "800" },
  band: {
    marginTop: 18,
    marginHorizontal: -20,
    marginBottom: -16,
    paddingLeft: 22,
    paddingRight: 16,
    paddingVertical: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  bandPressed: { opacity: 0.85 },
  bandPrice: { flexDirection: "row", alignItems: "flex-end", gap: 3, flexShrink: 0 },
  bandAmount: {
    color: CARD,
    fontFamily: "SofiaSansExtraCondensed-Black",
    fontSize: 38,
    lineHeight: 40,
  },
  bandPeriod: { color: "rgba(15,11,22,0.65)", fontSize: 14, fontWeight: "700", marginBottom: 6 },
  bandAction: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 },
  bandText: { color: CARD, fontSize: 17, fontWeight: "900", flexShrink: 1 },
  bandArrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: CARD,
    alignItems: "center",
    justifyContent: "center",
  },
  barcodeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 16,
  },
  barcode: { flexDirection: "row", height: 22 },
  bar: { height: "100%", backgroundColor: "#FFFFFF", marginRight: 1 },
  serial: {
    color: "rgba(255,255,255,0.4)",
    fontFamily: "Tektur-SemiBold",
    fontSize: 11,
    letterSpacing: 1.5,
  },
});
