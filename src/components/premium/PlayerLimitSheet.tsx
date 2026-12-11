// src/components/premium/PlayerLimitSheet.tsx
import React, { useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, View } from "react-native";
import { useNavigation, type NavigationProp, type ParamListBase } from "@react-navigation/native";
import { openStoreOverlay } from "../../navigation/openStoreOverlay";
import { useTranslation } from "react-i18next";

import CamButton from "../cam/CamButton";
import CamSheet from "../cam/CamSheet";
import CamText from "../cam/CamText";
import type { LockReason } from "../../game/playerLimits";
import { TIER_PLANS, tierPlanCents, type TierPlan } from "../../services/iapConstants";
import { purchaseItem } from "../../services/purchases";
import { openManageSubscription } from "../../services/subscriptionManagement";
import { useEntitlements } from "../../store/useEntitlements";
import { useLocalizedPrice } from "../../hooks/useLocalizedPrice";
import { alertPurchaseProblem } from "../../hooks/useStorePurchase";
import SubscriptionDisclosure, {
  type DisclosurePlan,
} from "../store/SubscriptionDisclosure";

type Props = {
  visible: boolean;
  /** Online lobby: the room keeps going, so no leaving it for the store. */
  allowStore?: boolean;
  /** The locked player count that was tapped. */
  count: number | null;
  reason: LockReason | null;
  onClose: () => void;
};

/** A plan's store price (fallback: our own price). */
function usePlanPrice(plan: TierPlan): string {
  const fallback = tierPlanCents(plan);
  return useLocalizedPrice(TIER_PLANS[plan].sku, fallback.cents, fallback.currency);
}

/**
 * Why a player count is locked and what unlocks it: Premium, Expert, or more
 * heroes. Buying here unlocks the count at once (the picker reads membership
 * live), so the player stays on the screen they were on.
 */
export default function PlayerLimitSheet({
  visible,
  count,
  reason,
  onClose,
  allowStore = true,
}: Props) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const hasStoreSubscription = useEntitlements().server.hasActiveStoreSubscription;
  const [buying, setBuying] = useState(false);
  const prices: Record<TierPlan, string> = {
    premium_monthly: usePlanPrice("premium_monthly"),
    expert_monthly: usePlanPrice("expert_monthly"),
    expert_lifetime: usePlanPrice("expert_lifetime"),
  };

  if (!reason || count === null) return null;

  const purchase = async (plan: TierPlan) => {
    setBuying(true);
    const outcome = await purchaseItem({ kind: "TIER", plan });
    setBuying(false);
    if (outcome.success) onClose();
    else alertPurchaseProblem(outcome, t);
  };

  // Lifetime over a billed monthly plan: the store keeps billing it until cancelled there.
  const buy = (plan: TierPlan) => {
    if (!TIER_PLANS[plan].lifetime || !hasStoreSubscription) {
      void purchase(plan);
      return;
    }
    Alert.alert(t("store_lifetime_sub_sheet_title"), t("store_lifetime_sub_sheet_body"), [
      { text: t("sub_manage_cta"), onPress: () => void openManageSubscription() },
      { text: t("store_lifetime_buy_anyway"), onPress: () => void purchase(plan) },
      { text: t("cancel"), style: "cancel" },
    ]);
  };

  const browseHeroes = () => {
    onClose();
    openStoreOverlay(navigation);
  };

  let body: string;
  switch (reason.kind) {
    case "PREMIUM":
      body = t("limit_premium_body", { count, free: reason.free });
      break;
    case "PREMIUM_AND_HEROES":
      body = t("limit_premium_heroes_body", { count });
      break;
    case "MORE_HEROES":
      body = t("limit_more_heroes_body", { owned: reason.owned, missing: reason.missing });
      break;
    case "ROOM_PERK":
      body = t("limit_room_perk_body");
      break;
  }

  const premiumCta = (
    <CamButton
      key="premium"
      title={t("limit_cta_premium", { price: prices.premium_monthly })}
      onPress={() => buy("premium_monthly")}
    />
  );
  const expertCtas = [
    <CamButton
      key="expert_lifetime"
      variant="secondary"
      title={t("limit_cta_expert_lifetime", { price: prices.expert_lifetime })}
      onPress={() => buy("expert_lifetime")}
    />,
    <CamButton
      key="expert_monthly"
      variant="secondary"
      title={t("limit_cta_expert_monthly", { price: prices.expert_monthly })}
      onPress={() => buy("expert_monthly")}
    />,
  ];
  const heroesCta = (
    <CamButton
      key="heroes"
      variant="secondary"
      title={t("limit_cta_browse_heroes")}
      onPress={browseHeroes}
    />
  );

  let ctas: React.ReactNode[];
  switch (reason.kind) {
    case "PREMIUM":
      ctas = [premiumCta, ...expertCtas];
      break;
    case "PREMIUM_AND_HEROES":
      // Expert covers both: membership and every hero.
      ctas = [...expertCtas, premiumCta];
      break;
    case "MORE_HEROES":
      ctas = allowStore ? [heroesCta, ...expertCtas] : expertCtas;
      break;
    case "ROOM_PERK":
      ctas = allowStore ? [heroesCta] : [];
      break;
  }

  // Whatever plans the buttons above offer, with their terms underneath.
  const offersPremium = reason.kind === "PREMIUM" || reason.kind === "PREMIUM_AND_HEROES";
  const offersExpert = reason.kind !== "ROOM_PERK";
  const expertName = t("store_expert_title");
  const plans: DisclosurePlan[] = [
    ...(offersPremium ? [{ name: t("store_premium_name"), price: prices.premium_monthly }] : []),
    ...(offersExpert
      ? [
          { name: expertName, price: prices.expert_monthly },
          { name: expertName, price: prices.expert_lifetime, lifetime: true },
        ]
      : []),
  ];

  return (
    <CamSheet
      visible={visible}
      onClose={onClose}
      title={t("limit_sheet_title", { count })}
      closeLabel={t("close")}
    >
      <View style={styles.body}>
        <CamText variant="subtitle" center>
          {body}
        </CamText>
        {buying ? <ActivityIndicator size="large" color="#FFFFFF" /> : ctas}
        {plans.length > 0 ? <SubscriptionDisclosure look="cam" plans={plans} /> : null}
      </View>
    </CamSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
});
