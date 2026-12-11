// src/components/profile/DeleteAccountSheet.tsx
import { createScaledStyles } from "../../utils/scale";
import React, { useState } from "react";
import { ActivityIndicator, Alert, Platform, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";

import CamSheet from "../cam/CamSheet";
import CamButton from "../cam/CamButton";
import CamText from "../cam/CamText";
import { openManageSubscription } from "../../services/subscriptionManagement";
import { deleteAccount } from "../../services/socialAuth";

type Props = {
  visible: boolean;
  onClose: () => void;
};

/**
 * Account deletion (App Store 5.1.1(v)): says what is removed, that purchases
 * stay with the Apple / Google account, and that a subscription must be
 * cancelled in the store. On confirm the server anonymizes the account and the
 * app falls back to a fresh guest.
 */
export default function DeleteAccountSheet({ visible, onClose }: Props) {
  const { t } = useTranslation();
  const [deleting, setDeleting] = useState(false);
  const store = Platform.OS === "ios" ? "Apple ID" : "Google Play";

  const confirm = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      onClose();
      Alert.alert(t("account_delete_done_title"), t("account_delete_done_body"));
    } catch {
      Alert.alert(t("store_alert_title"), t("account_delete_failed"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <CamSheet
      visible={visible}
      onClose={deleting ? () => {} : onClose}
      title={t("account_delete_title")}
      closeLabel={t("close")}
    >
      <View style={styles.body}>
        <CamText variant="subtitle" center>
          {t("account_delete_body")}
        </CamText>
        <CamText variant="subtitle" center>
          {t("account_delete_store_note", { store })}
        </CamText>
        <CamButton
          variant="secondary"
          icon="open-outline"
          title={t("account_delete_manage_subs")}
          onPress={() => void openManageSubscription()}
        />
        {deleting ? (
          <ActivityIndicator size="large" color="#FFFFFF" />
        ) : (
          <>
            <CamButton title={t("account_delete_confirm")} onPress={() => void confirm()} />
            <CamButton variant="secondary" title={t("cancel")} onPress={onClose} />
          </>
        )}
      </View>
    </CamSheet>
  );
}

const styles = createScaledStyles({
  body: { gap: 12 },
});
