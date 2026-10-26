// src/components/store/ExpertComponent.tsx
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";

import CustomText from "../common/CustomText";
import { formatPrice } from "../../game/unlocks";
import { PLAYER_LIMITS } from "../../game/playerLimits";
import { tierPlanCents, type TierPlan } from "../../services/iapConstants";

type Props = {
  onSelect: (plan: Extract<TierPlan, "expert_monthly" | "expert_lifetime">) => void;
  loading?: boolean;
};

/**
 * Maniac Package (the Expert tier): everything in Premium, every hero and
 * outfit while it is active, and online rooms of 18 where everyone may pick
 * any hero. One main button for monthly; "forever" as a small link under it.
 */
export default function ExpertComponent({ onSelect, loading }: Props) {
  const { t } = useTranslation();
  const monthly = tierPlanCents("expert_monthly");
  const forever = tierPlanCents("expert_lifetime");

  const benefits = [
    { icon: "⭐", text: t("store_expert_everything") },
    { icon: "🦸", text: t("store_expert_heroes") },
    { icon: "🌍", text: t("store_expert_online", { count: PLAYER_LIMITS.online.maniac }) },
  ];

  return (
    <View style={styles.outer}>
      <LinearGradient
        colors={["#1b0d3d", "#3b1478", "#1b0d3d"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.card}
      >
        <CustomText style={styles.title}>{t("store_expert_title")}</CustomText>
        <CustomText style={styles.subtitle}>{t("store_expert_subtitle")}</CustomText>

        <View style={styles.benefits}>
          {benefits.map((b) => (
            <View key={b.text} style={styles.row}>
              <CustomText style={styles.rowIcon}>{b.icon}</CustomText>
              <CustomText style={styles.rowText}>{b.text}</CustomText>
            </View>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => onSelect("expert_monthly")}
          disabled={loading}
          style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
        >
          <LinearGradient
            colors={["#C4B5FD", "#8B5CF6"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.ctaGradient}
          >
            <CustomText style={styles.ctaText}>
              {loading
                ? "..."
                : t("store_expert_cta_monthly", {
                    price: formatPrice(monthly.cents, monthly.currency),
                  })}
            </CustomText>
          </LinearGradient>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => onSelect("expert_lifetime")}
          disabled={loading}
          hitSlop={10}
          style={styles.foreverLink}
        >
          <CustomText style={styles.foreverText}>
            {t("store_expert_forever_link", {
              price: formatPrice(forever.cents, forever.currency),
            })}
          </CustomText>
        </Pressable>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "rgba(196,181,253,0.6)",
    overflow: "hidden",
  },
  card: { paddingVertical: 22, paddingHorizontal: 16, gap: 12 },
  title: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "900",
    textAlign: "center",
    letterSpacing: 1,
  },
  subtitle: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 14,
    textAlign: "center",
    marginTop: -6,
  },
  benefits: { gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255,255,255,0.07)",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  rowIcon: { fontSize: 18 },
  rowText: { flex: 1, color: "#E8D5FF", fontSize: 15, fontWeight: "600" },
  cta: { borderRadius: 16, overflow: "hidden", marginTop: 4 },
  ctaGradient: { paddingVertical: 16, alignItems: "center", borderRadius: 16 },
  ctaText: { color: "#1b0d3d", fontSize: 17, fontWeight: "900", letterSpacing: 0.3 },
  foreverLink: { alignSelf: "center", paddingVertical: 2 },
  foreverText: {
    color: "#C4B5FD",
    fontSize: 13,
    textDecorationLine: "underline",
  },
});
