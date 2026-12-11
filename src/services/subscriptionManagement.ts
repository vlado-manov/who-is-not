// src/services/subscriptionManagement.ts
import { Linking, Platform } from "react-native";
import { deepLinkToSubscriptions } from "expo-iap";

import { IAP_SKUS } from "./iapConstants";
import { IAPService } from "./iapService";
import { useAuthStore } from "../store/useUserStore";

/** Android application id (app.json `android.package`). */
const ANDROID_PACKAGE = "com.webtzar.whoisnot";
const APPLE_SUBSCRIPTIONS_URL = "https://apps.apple.com/account/subscriptions";
const PLAY_SUBSCRIPTIONS_URL = "https://play.google.com/store/account/subscriptions";

/** The monthly plan the player is most likely billed for (Google Play opens it directly). */
function billedSubscriptionSku(): string | null {
  const { premiumTier, premiumLifetime } = useAuthStore.getState().user;
  if (premiumTier === "EXPERT" && !premiumLifetime) return IAP_SKUS.EXPERT_MONTHLY;
  if (premiumTier === "PREMIUM") return IAP_SKUS.PREMIUM_MONTHLY;
  return null;
}

/**
 * The store page where the player manages or cancels their subscription. An
 * app cannot cancel a subscription itself: Apple and Google own it.
 */
export function getManageSubscriptionUrl(sku: string | null = billedSubscriptionSku()): string {
  if (Platform.OS === "ios") return APPLE_SUBSCRIPTIONS_URL;
  const skuParam = sku ? `sku=${encodeURIComponent(sku)}&` : "";
  return `${PLAY_SUBSCRIPTIONS_URL}?${skuParam}package=${ANDROID_PACKAGE}`;
}

/** iOS: Apple's own "manage subscriptions" sheet inside the app, else the web page. */
async function openAppleManageSheet(): Promise<boolean> {
  if (!(await IAPService.init())) return false;
  try {
    await deepLinkToSubscriptions();
    return true;
  } catch {
    return false;
  }
}

export async function openManageSubscription(sku?: string | null): Promise<void> {
  if (Platform.OS === "ios" && (await openAppleManageSheet())) return;
  try {
    await Linking.openURL(getManageSubscriptionUrl(sku ?? billedSubscriptionSku()));
  } catch {
    // No store app / browser: nothing more we can do from here.
  }
}
