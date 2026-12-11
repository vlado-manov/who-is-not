import { createScaledStyles } from "../../utils/scale";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import CustomText from "../common/CustomText";
import { useTranslation } from "react-i18next";
import { PLAYER_LIMITS } from "../../game/playerLimits";
import { TIER_PLANS, tierPlanCents } from "../../services/iapConstants";
import { useLocalizedPrice } from "../../hooks/useLocalizedPrice";
import { TIKTOK_ACCENT } from "../../constants/tiktokTheme";
import SubscriptionDisclosure from "./SubscriptionDisclosure";

const PAPER = "#FFF1CC";
const PAPER_EDGE = "#C99A45";
const INK = "#2B1247";
const INK_SOFT = "rgba(43,18,71,0.62)";
const CORNER = 22;
const NOTCH = 15;
const SHADOW_DROP = 6;

/** Listed under the player-count rows, in this order: no ads always last. */
const FEATURE_KEYS = ["store_premium_cam_questions", "store_premium_no_ads"];

type Props = {
  onSelect?: () => void;
  loading?: boolean;
  /** Outer spacing, e.g. a negative top margin to sit over the store picture. */
  style?: StyleProp<ViewStyle>;
  /** The legal lines under the card (the store shows them once at the bottom instead). */
  showDisclosure?: boolean;
};

/** What Premium adds to player counts, with the free limit for comparison. */
const LIMIT_ROWS = [
  { key: "store_premium_benefit_party", count: PLAYER_LIMITS.party.premium, free: PLAYER_LIMITS.party.free },
  { key: "store_premium_benefit_cam", count: PLAYER_LIMITS.cam.premium, free: PLAYER_LIMITS.cam.free },
  { key: "store_premium_benefit_online", count: PLAYER_LIMITS.online.premium, free: PLAYER_LIMITS.online.free },
];

/** Ticket outline: rounded corners and a half-circle bite on each side at every tear line. */
export function ticketPath(w: number, h: number, tears: number[]) {
  const R = CORNER;
  const r = NOTCH;
  const down = tears.map((y) => `V${y - r} A${r},${r} 0 0 0 ${w},${y + r}`).join(" ");
  const up = [...tears].reverse().map((y) => `V${y + r} A${r},${r} 0 0 0 0,${y - r}`).join(" ");
  return [
    `M${R},0 H${w - R} A${R},${R} 0 0 1 ${w},${R}`,
    down,
    `V${h - R} A${R},${R} 0 0 1 ${w - R},${h}`,
    `H${R} A${R},${R} 0 0 1 0,${h - R}`,
    up,
    `V${R} A${R},${R} 0 0 1 ${R},0 Z`,
  ].join(" ");
}

/** The tear-off stub: from the last tear line to the bottom, notches included. */
function stubPath(w: number, h: number, y: number) {
  const R = CORNER;
  const r = NOTCH;
  return [
    `M${r},${y} H${w - r} A${r},${r} 0 0 0 ${w},${y + r}`,
    `V${h - R} A${R},${R} 0 0 1 ${w - R},${h}`,
    `H${R} A${R},${R} 0 0 1 0,${h - R}`,
    `V${y + r} A${r},${r} 0 0 0 ${r},${y} Z`,
  ].join(" ");
}

function TearLine() {
  return (
    <View style={styles.tear}>
      {Array.from({ length: 22 }, (_, i) => (
        <View key={i} style={styles.tearDash} />
      ))}
    </View>
  );
}

/**
 * Premium is sold as an admission ticket to the party: cream paper, ink type,
 * a rubber stamp that thumps on when it appears. The buy action is the ticket's
 * own tear-off stub: an ink strip under the last tear line with the price and
 * a paper-coloured "Get Premium" pill. The whole ticket is tappable too.
 */
const PremiumComponent = ({ onSelect, loading, style, showDisclosure = true }: Props) => {
  const { t } = useTranslation();
  const premiumFallback = tierPlanCents("premium_monthly");
  const premiumPrice = useLocalizedPrice(
    TIER_PLANS.premium_monthly.sku,
    premiumFallback.cents,
    premiumFallback.currency,
  );
  const maxPlayers = Math.max(...LIMIT_ROWS.map((r) => r.count));

  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [tearY, setTearY] = useState(0);
  const [stubY, setStubY] = useState(0);

  const float = useRef(new Animated.Value(0)).current;
  const stamp = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    Animated.sequence([
      Animated.delay(550),
      Animated.spring(stamp, { toValue: 1, speed: 20, bounciness: 9, useNativeDriver: true }),
    ]).start();
    return () => loop.stop();
  }, [float, stamp]);

  const onCardLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s && s.w === width && s.h === height ? s : { w: width, h: height }));
  };
  const keepY = (set: React.Dispatch<React.SetStateAction<number>>) => (y: number) =>
    set((prev) => (prev === y ? prev : y));

  const ready = size && tearY > 0 && stubY > 0;

  return (
    <>
    <Animated.View
      style={[
        styles.outer,
        style,
        {
          transform: [
            { rotate: "-1.2deg" },
            { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) },
          ],
        },
      ]}
    >
      <Pressable
        onLayout={onCardLayout}
        onPress={onSelect}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={t("store_premium_cta")}
      >
        {({ pressed }) => (
          <>
            {ready ? (
              <Svg
                pointerEvents="none"
                width={size.w}
                height={size.h + SHADOW_DROP}
                style={StyleSheet.absoluteFill}
              >
                <Path
                  d={ticketPath(size.w, size.h, [tearY, stubY])}
                  fill={PAPER_EDGE}
                  transform={`translate(0 ${SHADOW_DROP})`}
                />
                <Path d={ticketPath(size.w, size.h, [tearY, stubY])} fill={PAPER} />
                <Path d={stubPath(size.w, size.h, stubY)} fill={pressed ? "#3A1A5E" : INK} />
              </Svg>
            ) : null}

            {/* ── Head of the ticket ─────────────────────────────────── */}
            <View
              style={styles.head}
              onLayout={(e) => keepY(setTearY)(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
            >
              <Text style={styles.kicker} maxFontSizeMultiplier={1.1}>
                {t("store_ticket_kicker")}
              </Text>
              <Text style={styles.name} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>
                {t("store_premium_name")}
              </Text>
              <CustomText style={styles.lead}>{t("store_premium_custom_packs")}</CustomText>
              <View style={styles.chips}>
                {["store_premium_chip_pick", "store_premium_chip_number", "store_premium_chip_input"].map((key) => (
                  <View key={key} style={styles.chip}>
                    <CustomText style={styles.chipText}>{t(key, { count: 10 })}</CustomText>
                  </View>
                ))}
              </View>

              {/* Rubber stamp: lands once, slightly crooked. */}
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.stamp,
                  {
                    opacity: stamp.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.6, 0.92] }),
                    transform: [
                      { rotate: "11deg" },
                      { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) },
                    ],
                  },
                ]}
              >
                <Text style={styles.stampText} maxFontSizeMultiplier={1}>
                  {t("store_ticket_stamp", { count: maxPlayers })}
                </Text>
              </Animated.View>
            </View>

            <TearLine />

            {/* ── What it lets you do ──────────────────────────────────── */}
            <View
              style={styles.body}
              onLayout={(e) => keepY(setStubY)(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
            >
              {LIMIT_ROWS.map((row) => (
                <View key={row.key} style={styles.row}>
                  <Ionicons name="checkmark" size={17} color={TIKTOK_ACCENT} />
                  <CustomText style={styles.rowText}>
                    {t(row.key, { count: row.count, free: row.free })}
                  </CustomText>
                </View>
              ))}
              {FEATURE_KEYS.map((key) => (
                <View key={key} style={styles.row}>
                  <Ionicons name="checkmark" size={17} color={TIKTOK_ACCENT} />
                  <CustomText style={styles.rowText}>{t(key)}</CustomText>
                </View>
              ))}
            </View>

            {/* ── The stub: price + buy ────────────────────────────────── */}
            <View style={styles.stub}>
              <View style={styles.priceCol}>
                <Text style={styles.price} maxFontSizeMultiplier={1.1}>
                  {premiumPrice}
                </Text>
                <CustomText style={styles.period}>{t("store_premium_price_period")}</CustomText>
              </View>
              <View style={[styles.pill, pressed && styles.pillPressed]}>
                <CustomText style={styles.pillText} numberOfLines={1}>
                  {loading ? "..." : t("store_premium_cta")}
                </CustomText>
                <Ionicons name="arrow-forward" size={18} color={INK} />
              </View>
            </View>
          </>
        )}
      </Pressable>
    </Animated.View>
    {showDisclosure ? (
      <SubscriptionDisclosure
        plans={[{ name: t("store_premium_name"), price: premiumPrice }]}
        style={styles.disclosure}
      />
    ) : null}
    </>
  );
};

const styles = createScaledStyles({
  outer: {
    marginHorizontal: 18,
    marginTop: 30,
    marginBottom: 8 + SHADOW_DROP,
  },
  disclosure: { marginHorizontal: 22, marginBottom: 8 },
  head: {
    paddingTop: 20,
    paddingBottom: 18,
    paddingHorizontal: 22,
  },
  kicker: {
    color: INK_SOFT,
    fontFamily: "Tektur-Bold",
    fontSize: 11,
    letterSpacing: 2.4,
    textTransform: "uppercase",
  },
  name: {
    color: INK,
    fontFamily: "SofiaSansExtraCondensed-Black",
    fontSize: 68,
    lineHeight: 70,
    marginTop: 2,
    marginRight: 92,
    textTransform: "uppercase",
  },
  lead: { color: INK, fontSize: 15, fontWeight: "800", marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  chip: {
    borderWidth: 1.5,
    borderColor: INK,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  chipText: { color: INK, fontSize: 12, fontWeight: "700" },
  stamp: {
    position: "absolute",
    top: 26,
    right: 16,
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 3,
    borderColor: TIKTOK_ACCENT,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
  },
  stampText: {
    color: TIKTOK_ACCENT,
    fontFamily: "SofiaSansExtraCondensed-Black",
    fontSize: 17,
    lineHeight: 18,
    textAlign: "center",
    textTransform: "uppercase",
  },
  tear: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginHorizontal: NOTCH + 8,
    height: 2,
  },
  tearDash: { width: 6, height: 2, borderRadius: 1, backgroundColor: "rgba(43,18,71,0.28)" },
  body: { paddingHorizontal: 22, paddingTop: 16, paddingBottom: 20, gap: 9 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  rowText: { flex: 1, color: INK, fontSize: 14, fontWeight: "600", lineHeight: 19 },
  stub: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingLeft: 24,
    paddingRight: 16,
    paddingTop: 20,
    paddingBottom: 20,
  },
  priceCol: { flexDirection: "row", alignItems: "flex-end", gap: 3, flexShrink: 0 },
  price: {
    color: PAPER,
    fontFamily: "SofiaSansExtraCondensed-Black",
    fontSize: 40,
    lineHeight: 42,
  },
  period: { color: "rgba(255,241,204,0.65)", fontSize: 14, fontWeight: "700", marginBottom: 6 },
  pill: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: PAPER,
    borderRadius: 999,
    paddingLeft: 18,
    paddingRight: 14,
    height: 50,
  },
  pillPressed: { transform: [{ scale: 0.96 }] },
  pillText: { color: INK, fontSize: 16, fontWeight: "900", flexShrink: 1 },
});

export default PremiumComponent;
