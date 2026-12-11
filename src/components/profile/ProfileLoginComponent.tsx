import { createScaledStyles } from "../../utils/scale";
import {
  ActivityIndicator,
  Alert,
  ImageSourcePropType,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import React, { useEffect, useState } from "react";
import { AntDesign } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import CustomButton from "../common/CustomButton";
import CustomText from "../common/CustomText";
import { images } from "../../../assets/images";
import { TT } from "../../constants/tiktokTheme";
import { useAuthStore } from "../../store/useUserStore";
import { fetchDevLoginUsers } from "../../api/users";
import {
  authErrorKey,
  isAppleSignInSupported,
  signInWithApple,
  signInWithGoogle,
  type SocialSignInResult,
} from "../../services/socialAuth";

const toSrc = (img: string | ImageSourcePropType): ImageSourcePropType =>
  typeof img === "string" ? { uri: img } : (img as ImageSourcePropType);

/** Sign-in options for a logged-out profile, as TikTok-style full-width buttons. */
const ProfileLoginComponent = () => {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const signInEmailPassword = useAuthStore((s) => s.signInEmailPassword);
  const [showLocalSignIn, setShowLocalSignIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("123412341234");
  const [loading, setLoading] = useState(false);
  const [seedUsers, setSeedUsers] = useState<Array<{ name: string; email: string }>>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!__DEV__ || !showLocalSignIn) return;
    let active = true;
    fetchDevLoginUsers()
      .then((res) => {
        if (!active) return;
        setSeedUsers(res.items ?? []);
        if (!email && (res.items?.length ?? 0) > 0) {
          setEmail(res.items[0].email);
        }
      })
      .catch(() => {
        if (!active) return;
        setSeedUsers([]);
      });
    return () => {
      active = false;
    };
  }, [showLocalSignIn]);

  const runSocial = async (signIn: () => Promise<SocialSignInResult>) => {
    if (busy) return;
    setBusy(true);
    try {
      await signIn();
    } catch (e) {
      Alert.alert(t("auth_alert_title"), t(authErrorKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const onLocalSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      setError("Email and password are required");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await signInEmailPassword(email.trim(), password.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* Apple's HIG: white button with a black logo on a dark background. iOS only. */}
      {isAppleSignInSupported ? (
        <CustomButton
          title={t("auth_apple_sign_in")}
          fullWidth
          btnSize="md"
          fontSize="sm"
          solidColor="#FFFFFF"
          titleColor="#000000"
          iconNode={<AntDesign name="apple" size={20} color="#000000" />}
          disabled={busy}
          onPress={() => void runSocial(signInWithApple)}
        />
      ) : null}
      <CustomButton
        title={t("auth_google_continue")}
        appearance="tertiary"
        fullWidth
        btnSize="md"
        fontSize="sm"
        icon={toSrc(images.googleIcon)}
        iconSize={20}
        disabled={busy}
        onPress={() => void runSocial(signInWithGoogle)}
      />
      <CustomText variant="p-small" style={styles.note}>
        {t("auth_optional_note")}
      </CustomText>
      {/* Email sign-in only exists for the seeded test accounts: never in a release build. */}
      {__DEV__ ? (
      <CustomButton
        title="Sign in with email"
        appearance="secondary"
        fullWidth
        btnSize="md"
        fontSize="sm"
        onPress={() => setShowLocalSignIn((v) => !v)}
      />
      ) : null}

      {__DEV__ && showLocalSignIn ? (
        <View style={styles.form}>
          <CustomText variant="p-small" style={styles.note}>
            Use seeded user email + password 123412341234
          </CustomText>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="seed user email"
            placeholderTextColor={TT.text2}
            selectionColor={TT.primary}
            style={styles.input}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            placeholder="password"
            placeholderTextColor={TT.text2}
            selectionColor={TT.primary}
            style={styles.input}
          />

          {seedUsers.length > 0 ? (
            <View style={styles.seedUsers}>
              {seedUsers.slice(0, 20).map((u) => (
                <TouchableOpacity
                  key={u.email}
                  onPress={() => setEmail(u.email)}
                  style={styles.seedUser}
                >
                  <CustomText variant="p-xsmall">{u.name}</CustomText>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {loading ? (
            <ActivityIndicator color={TT.text} />
          ) : (
            <CustomButton
              title="Sign In"
              fullWidth
              btnSize="sm"
              fontSize="sm"
              onPress={() => void onLocalSignIn()}
            />
          )}
          {error ? (
            <CustomText variant="p-small" textColor={TT.primary}>
              {error}
            </CustomText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = createScaledStyles({
  root: {
    // Same side margin as the profile cards.
    marginHorizontal: 16,
    gap: 12,
  },
  form: {
    borderRadius: TT.cardRadius,
    backgroundColor: TT.surface,
    padding: 12,
    gap: 10,
  },
  note: {
    color: TT.text2,
    textAlign: "center",
  },
  input: {
    height: 44,
    borderRadius: TT.radius,
    backgroundColor: TT.surface2,
    paddingHorizontal: 12,
    color: TT.text,
    fontFamily: "TikTokSans-Medium",
    fontSize: 15,
  },
  seedUsers: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  seedUser: {
    borderRadius: TT.radius,
    backgroundColor: TT.surface2,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
});

export default ProfileLoginComponent;
