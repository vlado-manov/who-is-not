// src/components/store/LifetimeSubscriptionSheet.tsx
import React from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";

import CamSheet from "../cam/CamSheet";
import CamButton from "../cam/CamButton";
import CamText from "../cam/CamText";
import { openManageSubscription } from "../../services/subscriptionManagement";

type Props = {
  visible: boolean;
  onClose: () => void;
  onBuyAnyway: () => void;
};

/**
 * Before buying Maniac Package forever while a monthly plan is still billed:
 * the store keeps charging the monthly plan until it is cancelled there.
 */
export default function LifetimeSubscriptionSheet({ visible, onClose, onBuyAnyway }: Props) {
  const { t } = useTranslation();
  return (
    <CamSheet
      visible={visible}
      onClose={onClose}
      title={t("store_lifetime_sub_sheet_title")}
      closeLabel={t("close")}
    >
      <View style={styles.body}>
        <CamText variant="subtitle" center>
          {t("store_lifetime_sub_sheet_body")}
        </CamText>
        <CamButton title={t("sub_manage_cta")} onPress={() => void openManageSubscription()} />
        <CamButton variant="secondary" title={t("store_lifetime_buy_anyway")} onPress={onBuyAnyway} />
      </View>
    </CamSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
});
