// src/components/store/SubscriptionDisclosure.tsx
import { createScaledStyles } from "../../utils/scale";
import React from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { useTranslation } from "react-i18next";

import CustomText from "../common/CustomText";
import CamText from "../cam/CamText";
import { openLegalPage } from "../../constants/legal";
import { useStorePurchase } from "../../hooks/useStorePurchase";

export type DisclosurePlan = {
  /** Plan name as shown on the card, e.g. "Premium". */
  name: string;
  /** Store-localized price (per month, or once for a lifetime plan). */
  price: string;
  /** Lifetime = a one-time purchase, not a subscription. */
  lifetime?: boolean;
};

type Props = {
  plans: DisclosurePlan[];
  /** "tt": TikTok-style screens (store). "cam": the Cam sheets. */
  look?: "tt" | "cam";
  /** Text colour; links use the same colour, underlined. */
  color?: string;
  showRestore?: boolean;
  style?: StyleProp<ViewStyle>;
};

const DEFAULT_COLOR = "rgba(255,255,255,0.72)";

/**
 * What the store requires next to a subscription (Apple 3.1.2, Google Play):
 * plan, period and price, the renewal / payment / cancellation terms, links to
 * the Terms of Use and Privacy Policy, and a way to restore purchases.
 */
export default function SubscriptionDisclosure({
  plans,
  look = "tt",
  color = DEFAULT_COLOR,
  showRestore = true,
  style,
}: Props) {
  const { t, i18n } = useTranslation();
  const { restore, isLoading } = useStorePurchase();
  const Txt = look === "cam" ? CamText : CustomText;
  const ios = Platform.OS === "ios";

  const monthly = plans.filter((p) => !p.lifetime);
  const lifetime = plans.filter((p) => p.lifetime);
  // One plan: its own price. Several: "the price shown" next to each plan.
  const renewPrice = monthly.length === 1 ? monthly[0].price : t("sub_price_shown");

  const text = [styles.text, { color }];
  const link = [styles.text, styles.link, { color }];

  return (
    <View style={[styles.wrap, style]}>
      {plans.map((p) => (
        <Txt key={`${p.name}-${p.lifetime ? "once" : "month"}`} style={[...text, styles.plan]}>
          {t(p.lifetime ? "sub_plan_lifetime_line" : "sub_plan_monthly_line", {
            plan: p.name,
            price: p.price,
          })}
        </Txt>
      ))}
      {monthly.length > 0 ? (
        <Txt style={text}>
          {t(ios ? "sub_legal_renew_ios" : "sub_legal_renew_android", { price: renewPrice })}
        </Txt>
      ) : null}
      {lifetime.length > 0 ? (
        <Txt style={text}>
          {t(ios ? "sub_legal_lifetime_ios" : "sub_legal_lifetime_android")}
        </Txt>
      ) : null}
      <View style={styles.links}>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => openLegalPage("terms", i18n.language)}>
          <Txt style={link}>{t("legal_terms_of_use")}</Txt>
        </Pressable>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => openLegalPage("privacy", i18n.language)}>
          <Txt style={link}>{t("legal_privacy_policy")}</Txt>
        </Pressable>
        {showRestore ? (
          <Pressable accessibilityRole="button" hitSlop={8} disabled={isLoading} onPress={() => void restore()}>
            <Txt style={link}>{isLoading ? t("store_restoring") : t("store_restore")}</Txt>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = createScaledStyles({
  wrap: { gap: 6, paddingHorizontal: 4 },
  text: { fontSize: 12, lineHeight: 16, textAlign: "center", opacity: 1 },
  plan: { fontWeight: "700" },
  link: { textDecorationLine: "underline" },
  links: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: 16,
    rowGap: 6,
    marginTop: 2,
  },
});
