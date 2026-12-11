// src/components/store/DonatePicker.tsx
import { createScaledStyles } from "../../utils/scale";
import React, { useEffect, useState } from "react";
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import CamSheet from "../cam/CamSheet";
import CamButton from "../cam/CamButton";
import CamText from "../cam/CamText";
import { IAP_FALLBACK_PRICES, TIP_SKUS } from "../../services/iapConstants";
import { useLocalizedPrice } from "../../hooks/useLocalizedPrice";
import { TIKTOK_ACCENT } from "../../constants/tiktokTheme";
import AudioManager from "../../utils/audioManager";

type Props = {
  visible: boolean;
  loading?: boolean;
  onClose: () => void;
  /** The chosen tip's store id. */
  onConfirm: (sku: string) => void;
};

/** The big amounts have several jokes that take turns; the small ones one each. */
const QUIP_VARIANTS: Record<string, number> = { "50": 6, "100": 6, "250": 6 };

/** "com.whoisnot.tip.5" → "store_tip_quip_5"; "tip.50" + variant 2 → "store_tip_quip_50_2". */
const quipKey = (sku: string, variant: number) => {
  const amount = sku.split(".").pop() ?? "";
  return QUIP_VARIANTS[amount] ? `store_tip_quip_${amount}_${variant}` : `store_tip_quip_${amount}`;
};

/** A different variant from the last one (1-based). */
const nextVariant = (sku: string, last: number) => {
  const count = QUIP_VARIANTS[sku.split(".").pop() ?? ""] ?? 1;
  if (count < 2) return 1;
  const n = 1 + Math.floor(Math.random() * (count - 1));
  return n >= last ? n + 1 : n;
};

/** A tip's price, whole amounts without ",00" (the store's price when known). */
function useTipPrice(sku: string): string {
  const fallback = IAP_FALLBACK_PRICES[sku];
  return useLocalizedPrice(sku, fallback.cents, fallback.currency).replace(/[.,]00(?=\D*$)/, "");
}

/**
 * "Support the game": pick how much. The small amounts first; "Other" opens
 * bigger ones. The stores only sell fixed prices, so there is no typed amount.
 */
export default function DonatePicker({ visible, loading, onClose, onConfirm }: Props) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<string>(TIP_SKUS.main[1]);
  const [variant, setVariant] = useState(1);
  // A new joke every time an amount is picked (big amounts have several).
  const choose = (sku: string) => {
    setChosen(sku);
    setVariant((v) => nextVariant(sku, v));
  };
  const [more, setMore] = useState(false);

  // Every opening starts from the small amounts again.
  useEffect(() => {
    if (!visible) return;
    choose(TIP_SKUS.main[1]);
    setMore(false);
  }, [visible]);

  const pick = (sku: string) => {
    AudioManager.playButtonClick();
    choose(sku);
  };
  const toggleMore = () => {
    AudioManager.playButtonClick();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setMore((m) => {
      const next = !m;
      choose(next ? TIP_SKUS.more[0] : TIP_SKUS.main[1]);
      return next;
    });
  };

  const chosenPrice = useTipPrice(chosen);

  const Tile = ({ sku }: { sku: string }) => {
    const on = chosen === sku;
    const price = useTipPrice(sku);
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        onPress={() => pick(sku)}
        style={({ pressed }) => [styles.tile, on && styles.tileOn, pressed && styles.tilePressed]}
      >
        <Text style={[styles.amount, on && styles.amountOn]} maxFontSizeMultiplier={1.1}>
          {price}
        </Text>
      </Pressable>
    );
  };

  return (
    <CamSheet visible={visible} onClose={onClose} title={t("store_donate_pick_title")} closeLabel={t("close")}>
      <CamText variant="subtitle" center style={styles.lead}>
        {t("store_donate_pick_body")}
      </CamText>

      <View style={styles.grid}>
        {TIP_SKUS.main.map((sku) => (
          <Tile key={sku} sku={sku} />
        ))}
      </View>

      {more ? (
        <View style={styles.row}>
          {TIP_SKUS.more.map((sku) => (
            <Tile key={sku} sku={sku} />
          ))}
        </View>
      ) : null}

      {/* A one-liner for the chosen amount; it changes as you pick. */}
      <CamText key={`${chosen}-${variant}`} variant="body" center style={styles.quip}>
        {t(quipKey(chosen, variant))}
      </CamText>

      <Pressable onPress={toggleMore} hitSlop={10} style={styles.otherLink} accessibilityRole="button">
        <CamText variant="body" center style={styles.otherText}>
          {more ? t("store_donate_pick_less") : t("store_donate_pick_other")}
        </CamText>
      </Pressable>

      <CamButton
        title={loading ? "..." : t("store_donate_pick_cta", { price: chosenPrice })}
        onPress={() => onConfirm(chosen)}
        disabled={loading}
      />
    </CamSheet>
  );
}

const styles = createScaledStyles({
  lead: { marginTop: -4, marginBottom: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  row: { flexDirection: "row", gap: 10, marginTop: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: "22%",
    height: 72,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.12)",
  },
  tileOn: { backgroundColor: "rgba(241,147,32,0.16)", borderColor: TIKTOK_ACCENT },
  tilePressed: { transform: [{ scale: 0.96 }] },
  amount: {
    color: "#FFFFFF",
    fontFamily: "SofiaSansExtraCondensed-Black",
    fontSize: 30,
    lineHeight: 32,
  },
  amountOn: { color: TIKTOK_ACCENT },
  quip: { marginTop: 16, minHeight: 46, color: TIKTOK_ACCENT },
  otherLink: { alignSelf: "center", paddingVertical: 10 },
  otherText: { opacity: 0.75, textDecorationLine: "underline" },
});
