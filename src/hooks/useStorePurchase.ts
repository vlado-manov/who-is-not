/**
 * useStorePurchase — the store connection, "Restore purchases", and the
 * translated messages for purchases that did not simply succeed. Buying goes
 * through services/purchases.ts (purchaseItem), the one purchase path for
 * heroes, skins, bundles, tips and membership.
 */
import { useState, useCallback, useEffect } from "react";
import { Alert } from "react-native";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import { IAPService } from "../services/iapService";
import {
  restorePurchases,
  type PurchaseFailure,
  type PurchaseOutcome,
  type RestoreOutcome,
} from "../services/purchases";

type RestoreState = "idle" | "loading" | "success" | "error";

const FAILURE_MESSAGE_KEYS: Record<PurchaseFailure, string> = {
  unavailable: "store_unavailable",
  owned_by_other: "store_owned_by_other",
  already_owned: "store_already_owned",
  confirm_later: "store_confirm_later",
  no_account: "store_account_needed",
  failed: "lock_purchase_failed",
};

/**
 * Tells the player why a purchase did not complete. Says nothing when they
 * cancelled it themselves. Call only for `success: false`.
 */
export function alertPurchaseProblem(outcome: PurchaseOutcome, t: TFunction): void {
  if (outcome.cancelled) return;
  if (outcome.pending) {
    Alert.alert(t("store_pending_title"), t("store_pending_body"));
    return;
  }
  Alert.alert(t("store_alert_title"), t(FAILURE_MESSAGE_KEYS[outcome.failure ?? "failed"]));
}

function alertRestoreOutcome(outcome: RestoreOutcome, t: TFunction): void {
  if (outcome.status === "restored") {
    Alert.alert(
      t("store_restore_done_title"),
      t("store_restore_done_body", { count: outcome.restored }),
    );
    return;
  }
  if (outcome.status === "nothing") {
    Alert.alert(t("store_restore_done_title"), t("store_restore_nothing"));
    return;
  }
  const key =
    outcome.reason === "rate_limited"
      ? "store_restore_rate_limited"
      : outcome.reason === "unavailable"
        ? "store_unavailable"
        : outcome.reason === "no_account"
          ? "store_account_needed"
          : "store_restore_failed";
  Alert.alert(t("store_alert_title"), t(key));
}

export function useStorePurchase() {
  const { t } = useTranslation();
  const [state, setState] = useState<RestoreState>("idle");

  useEffect(() => {
    // Usually already connected by iapListener; this retries after a failed start.
    void IAPService.init();
  }, []);

  const restore = useCallback(async () => {
    setState("loading");
    try {
      const outcome = await restorePurchases();
      setState(outcome.status === "failed" ? "error" : "success");
      alertRestoreOutcome(outcome, t);
    } catch {
      setState("error");
      Alert.alert(t("store_alert_title"), t("store_restore_failed"));
    }
  }, [t]);

  return { state, restore, isLoading: state === "loading" };
}
