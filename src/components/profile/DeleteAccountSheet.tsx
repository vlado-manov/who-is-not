// src/components/profile/DeleteAccountSheet.tsx
import { createScaledStyles } from "../../utils/scale";
import React, { useEffect, useState } from "react";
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

const POINTS = [
  "account_delete_point_data",
  "account_delete_point_signout",
  "account_delete_point_purchases",
  "account_delete_point_subs",
  "account_delete_point_final",
] as const;

/**
 * Account deletion (App Store 5.1.1(v)) behind three confirmations:
 * 1. what is removed + store note, 2. "Are you sure?" with what happens next,
 * 3. a native destructive alert. On confirm the server anonymizes the account
 * and the app falls back to a fresh guest.
 */
export default function DeleteAccountSheet({ visible, onClose }: Props) {
  const { t } = useTranslation();
  const [deleting, setDeleting] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const store = Platform.OS === "ios" ? "Apple ID" : "Google Play";

  useEffect(() => {
    if (visible) setStep(1);
  }, [visible]);

  const askFinal = () => {
    Alert.alert(t("account_delete_final_title"), t("account_delete_final_body"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("account_delete_final_btn"),
        style: "destructive",
        onPress: () => void confirm(),
      },
    ]);
  };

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
      title={t(step === 1 ? "account_delete_title" : "account_delete_step2_title")}
      closeLabel={t("close")}
    >
      {step === 1 ? (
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
          <CamButton title={t("account_delete_continue")} onPress={() => setStep(2)} />
          <CamButton variant="secondary" title={t("cancel")} onPress={onClose} />
        </View>
      ) : (
        <View style={styles.body}>
          <CamText variant="subtitle">{t("account_delete_what_happens")}</CamText>
          {POINTS.map((key) => (
            <View key={key} style={styles.point}>
              <CamText variant="subtitle">•</CamText>
              <CamText variant="subtitle" style={styles.pointText}>
                {t(key, { store })}
              </CamText>
            </View>
          ))}
          {deleting ? (
            <ActivityIndicator size="large" color="#FFFFFF" />
          ) : (
            <>
              <CamButton title={t("account_delete_confirm")} onPress={askFinal} />
              <CamButton variant="secondary" title={t("cancel")} onPress={onClose} />
            </>
          )}
        </View>
      )}
    </CamSheet>
  );
}

const styles = createScaledStyles({
  body: { gap: 12 },
  point: { flexDirection: "row", gap: 8 },
  pointText: { flex: 1 },
});
