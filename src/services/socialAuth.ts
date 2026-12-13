import { Platform } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import { ApiError } from "../api/types";
import { authApi } from "./authApi";
import { completeSignIn, deleteAccountAndReset, signOutToGuest } from "./sessionManager";
import { useAuthStore } from "../store/useUserStore";
import {
  clearPendingAppleName,
  loadPendingAppleName,
  savePendingAppleName,
} from "./secureSession";

export type SocialSignInResult = "success" | "cancelled";

/** Translation key for an error shown to the player. */
export type AuthErrorKey =
  | "auth_error_generic"
  | "auth_error_network"
  | "auth_error_provider_linked"
  | "auth_error_unavailable"
  | "auth_error_merged";

export const isAppleSignInSupported = Platform.OS === "ios";

let googleConfigured = false;

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

/** False when the client IDs are missing from the bundle (the native configure would reject). */
function configureGoogle(): boolean {
  if (googleConfigured) return true;
  if (!GOOGLE_WEB_CLIENT_ID || (Platform.OS === "ios" && !GOOGLE_IOS_CLIENT_ID)) {
    if (__DEV__) console.warn("[auth] EXPO_PUBLIC_GOOGLE_* client IDs are missing");
    return false;
  }
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID,
  });
  googleConfigured = true;
  return true;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function isAppleCancel(e: unknown): boolean {
  return (
    typeof e === "object" && e !== null && (e as { code?: string }).code === "ERR_REQUEST_CANCELED"
  );
}

export async function signInWithApple(): Promise<SocialSignInResult> {
  const rawNonce = toHex(Crypto.getRandomBytes(32));
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    rawNonce,
  );
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (e) {
    if (isAppleCancel(e)) return "cancelled";
    throw e;
  }
  if (!credential.identityToken) throw new Error("Apple returned no identity token");

  if (credential.fullName?.givenName || credential.fullName?.familyName) {
    await savePendingAppleName({
      givenName: credential.fullName.givenName,
      familyName: credential.fullName.familyName,
    });
  }
  const fullName = (await loadPendingAppleName()) ?? undefined;
  const identityToken = credential.identityToken;
  await completeSignIn((proof) =>
    authApi.apple(
      { identityToken, rawNonce, fullName, authorizationCode: credential.authorizationCode },
      proof,
    ),
  );
  await clearPendingAppleName();
  return "success";
}

export async function signInWithGoogle(): Promise<SocialSignInResult> {
  if (!configureGoogle()) throw new Error("Google Sign-In is not configured");
  if (Platform.OS === "android") {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }
  let idToken: string | null;
  try {
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) return "cancelled";
    idToken = response.data.idToken;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.SIGN_IN_CANCELLED) return "cancelled";
    throw e;
  }
  if (!idToken) throw new Error("Google returned no id token");
  const token = idToken;
  await completeSignIn((proof) => authApi.google(token, proof));
  return "success";
}

/** A fresh Apple authorizationCode for account deletion; null when not possible or cancelled. */
export async function getAppleAuthorizationCode(): Promise<string | null> {
  if (!isAppleSignInSupported) return null;
  try {
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [] });
    return credential.authorizationCode ?? null;
  } catch {
    return null;
  }
}

/** Forgets the Google account on the device so the next sign-in shows the chooser. */
export async function signOutProviders(): Promise<void> {
  if (!configureGoogle()) return;
  try {
    await GoogleSignin.signOut();
  } catch {
    // Not signed in with Google on this device.
  }
}

export function authErrorKey(e: unknown): AuthErrorKey {
  if (e instanceof ApiError) {
    switch (e.code) {
      case "PROVIDER_ALREADY_LINKED":
        return "auth_error_provider_linked";
      case "ACCOUNT_UNAVAILABLE":
        return "auth_error_unavailable";
      case "GUEST_ALREADY_MERGED":
        return "auth_error_merged";
      case "NETWORK_ERROR":
      case "TIMEOUT":
        return "auth_error_network";
      default:
        return "auth_error_generic";
    }
  }
  return "auth_error_generic";
}

/** Sign out: this device continues as a new guest. */
export async function signOutAccount(): Promise<void> {
  void signOutProviders();
  await signOutToGuest();
}

/**
 * Deletes the account. For an Apple-linked account a fresh Apple code is
 * requested first (so Apple can revoke the token); failing that never blocks.
 */
export async function deleteAccount(): Promise<void> {
  const { user } = useAuthStore.getState();
  const appleLinked = user.identities?.some((i) => i.provider === "APPLE") === true;
  const code = appleLinked ? await getAppleAuthorizationCode() : null;
  await deleteAccountAndReset(code);
  void signOutProviders();
}
