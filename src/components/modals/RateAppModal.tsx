// src/components/modals/RateAppModal.tsx
import { createScaledStyles, scaleOnce, useScale } from "../../utils/scale";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { apiPost } from "../../api/client";
import { useAuthStore } from "../../store/useUserStore";
import AudioManager from "../../utils/audioManager";
import AppImage from "../AppImage";
import CamText from "../cam/CamText";
import { TIKTOK_ACCENT, TIKTOK_ON_ACCENT } from "../../constants/tiktokTheme";
import { MODAL_ORIENTATIONS } from "../../constants/modalOrientations";

const STORE_URL_IOS = "itms-apps://itunes.apple.com/app/id6841547539";
const STORE_URL_ANDROID = "market://details?id=com.webtzar.whoisnot";

/** The heroes standing on top of the card: height / width, and how much the card covers. */
const REVIEW_ART_URI =
  "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/b8300793-c232-47ff-9332-48047dd5ff78-htpIcon.webp";
const REVIEW_ART_ASPECT = 1.282;
const REVIEW_ART_TUCK = 0.3;
const REVIEW_ART_MAX = 300;

/** Warm cream card with muted plum text, gold stars and our orange button. */
const CARD_BG = "#FFFBF5";
const CARD_TEXT = "#8E5560";
const CARD_TEXT_SOFT = "rgba(142,85,96,0.7)";
const FIELD_BG = "#F4ECE3";
const STAR_ON = "#FFC61A";
const STAR_OFF = "#E8DFD3";
const STAR_SIZE = 52;
const STAR_COUNT = 5;
const SIDE = 22;

/** From this rating up the player is sent to the store; below, asked what to improve. */
const STORE_RATING = 4;
const FEEDBACK_MAX_LEN = 300;
const THANKS_MS = 2200;
/** Stand-up one-liners under the title (`review_fun_1` … `review_fun_5`). */
const FUN_LINES = 5;

type Step = "rate" | "feedback" | "thanks";

/** One star (a vector icon, so it shows in every font) that pops when picked. */
function Star({
  selected,
  label,
  onPress,
}: {
  selected: boolean;
  label: string;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const pop = () =>
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.3, duration: 110, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, speed: 22, bounciness: 14, useNativeDriver: true }),
    ]).start();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => {
        AudioManager.playButtonClick();
        pop();
        onPress();
      }}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <Ionicons name="star" size={scaleOnce(STAR_SIZE)} color={selected ? STAR_ON : STAR_OFF} />
        {/* A soft highlight on lit stars, like a glossy sticker. */}
        {selected ? <View pointerEvents="none" style={styles.starShine} /> : null}
      </Animated.View>
    </Pressable>
  );
}

type Props = {
  visible: boolean;
  onClose: () => void;
};

/**
 * "Review the game": a cream card in the middle of the screen with our heroes
 * peeking over its top edge, five big stars (all lit to start) and one orange
 * "Rate us" button. Four or five stars open the store page; fewer ask what to
 * improve and send that to the backend. Ends with a short thanks.
 */
export default function RateAppModal({ visible, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { s: uiScale, sz } = useScale();
  const [rating, setRating] = useState(STAR_COUNT);
  const [step, setStep] = useState<Step>("rate");
  const [feedback, setFeedback] = useState("");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const appear = useRef(new Animated.Value(0)).current;
  /** A different playful line each time it opens. */
  const [funLine, setFunLine] = useState(0);

  // Tablets: everything grows with the scale (phones: sz is identity). The art
  // is also capped by the height so the whole popup fits a landscape iPad.
  const cardWidth = Math.min(sz(380), windowWidth - sz(SIDE) * 2);
  const isLandscape = windowWidth > windowHeight;
  const artWidth =
    uiScale > 1
      ? // Tablets: big art, limited only so the popup still fits the height.
        Math.min(
          sz(360),
          cardWidth * 0.95,
          (windowHeight * (isLandscape ? 0.45 : 0.5)) / REVIEW_ART_ASPECT,
        )
      : Math.min(REVIEW_ART_MAX, cardWidth * 0.82);

  // A fresh start every time it opens; nothing fires after it closes.
  useEffect(() => {
    if (!visible) {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setRating(STAR_COUNT);
      setStep("rate");
      setFeedback("");
      return;
    }
    setFunLine(Math.floor(Math.random() * FUN_LINES));
    appear.setValue(0);
    Animated.spring(appear, { toValue: 1, speed: 13, bounciness: 9, useNativeDriver: true }).start();
  }, [appear, visible]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const thankAndClose = () => {
    setStep("thanks");
    timers.current.push(setTimeout(onClose, THANKS_MS));
  };

  const rateUs = () => {
    AudioManager.playButtonClick();
    if (rating < STORE_RATING) {
      setStep("feedback");
      return;
    }
    const url = Platform.OS === "ios" ? STORE_URL_IOS : STORE_URL_ANDROID;
    void Linking.canOpenURL(url)
      .then((ok) => (ok ? Linking.openURL(url) : undefined))
      .catch(() => {});
    thankAndClose();
  };

  const submitFeedback = () => {
    Keyboard.dismiss();
    AudioManager.playButtonClick();
    void apiPost(
      "/app-feedback",
      {
        rating,
        text: feedback,
        platform: Platform.OS,
        userId: user.isGuest ? null : user.id,
        userEmail: user.isGuest ? null : (user.email ?? null),
        userName: user.isGuest ? null : user.name,
        language: i18n.language?.slice(0, 2).toUpperCase() ?? "EN",
      },
      { skipAuth: true, skipContractCheck: true },
    ).catch(() => {});
    thankAndClose();
  };

  const title =
    step === "rate"
      ? t("review_title")
      : step === "feedback"
        ? t("review_feedback_title")
        : t("review_thanks_title");

  return (
    <Modal supportedOrientations={MODAL_ORIENTATIONS} visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <BlurView intensity={22} tint="dark" style={StyleSheet.absoluteFill} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("close")}
        style={[StyleSheet.absoluteFill, styles.dim]}
        onPress={onClose}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.center}
        pointerEvents="box-none"
      >
        <Animated.View
          style={{
            width: cardWidth,
            alignItems: "center",
            opacity: appear,
            transform: [
              { scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
            ],
          }}
        >
          {/* Our heroes peeking over the card's top edge (behind the card). */}
          {step !== "thanks" && (
            <AppImage
              source={{ uri: REVIEW_ART_URI }}
              contentFit="contain"
              style={[
                styles.art,
                {
                  width: artWidth,
                  height: artWidth * REVIEW_ART_ASPECT,
                  marginBottom: -artWidth * REVIEW_ART_ASPECT * REVIEW_ART_TUCK,
                },
              ]}
            />
          )}

          <View style={styles.card}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("close")}
              hitSlop={12}
              style={styles.close}
              onPress={onClose}
            >
              <Ionicons name="close" size={30} color={CARD_TEXT} />
            </Pressable>

            <CamText variant="title" center color={CARD_TEXT} style={styles.title}>
              {title}
            </CamText>

            {step === "rate" && (
              <>
                <CamText variant="body" center color={CARD_TEXT_SOFT} style={styles.fun}>
                  {t(`review_fun_${funLine + 1}`)}
                </CamText>
                <View style={styles.stars}>
                  {Array.from({ length: STAR_COUNT }, (_, i) => (
                    <Star
                      key={i}
                      selected={i < rating}
                      label={t("review_star_label", { n: i + 1 })}
                      onPress={() => setRating(i + 1)}
                    />
                  ))}
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={rateUs}
                  style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
                >
                  <CamText variant="title" center color={TIKTOK_ON_ACCENT} style={styles.ctaText}>
                    {t("review_cta")}
                  </CamText>
                </Pressable>
              </>
            )}

            {step === "feedback" && (
              <>
                <CamText variant="body" center color={CARD_TEXT_SOFT}>
                  {t("review_feedback_subtitle")}
                </CamText>
                <TextInput
                  value={feedback}
                  onChangeText={setFeedback}
                  maxLength={FEEDBACK_MAX_LEN}
                  placeholder={t("review_feedback_placeholder")}
                  placeholderTextColor={CARD_TEXT_SOFT}
                  selectionColor={TIKTOK_ACCENT}
                  multiline
                  autoFocus
                  style={styles.field}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={feedback.trim().length === 0}
                  onPress={submitFeedback}
                  style={({ pressed }) => [
                    styles.cta,
                    pressed && styles.ctaPressed,
                    feedback.trim().length === 0 && styles.ctaDisabled,
                  ]}
                >
                  <CamText variant="title" center color={TIKTOK_ON_ACCENT} style={styles.ctaText}>
                    {t("review_feedback_send")}
                  </CamText>
                </Pressable>
              </>
            )}

            {step === "thanks" && (
              <>
                <Ionicons name="heart" size={56} color={TIKTOK_ACCENT} style={styles.thanksIcon} />
                <CamText variant="body" center color={CARD_TEXT_SOFT}>
                  {t("review_thanks_body")}
                </CamText>
              </>
            )}
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = createScaledStyles({
  dim: { backgroundColor: "rgba(0,0,0,0.35)" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  art: { zIndex: 0 },
  card: {
    zIndex: 1,
    alignSelf: "stretch",
    backgroundColor: CARD_BG,
    borderRadius: 34,
    paddingTop: 34,
    paddingBottom: 30,
    paddingHorizontal: 24,
    gap: 22,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  close: { position: "absolute", top: 18, right: 20, zIndex: 3 },
  title: { paddingHorizontal: 24, lineHeight: 36 },
  fun: { marginTop: -10, paddingHorizontal: 6 },
  stars: { flexDirection: "row", justifyContent: "center", gap: 6 },
  starShine: {
    position: "absolute",
    top: STAR_SIZE * 0.22,
    left: STAR_SIZE * 0.36,
    width: STAR_SIZE * 0.12,
    height: STAR_SIZE * 0.22,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.65)",
    transform: [{ rotate: "20deg" }],
  },
  cta: {
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: TIKTOK_ACCENT,
    shadowColor: TIKTOK_ACCENT,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  ctaPressed: { transform: [{ scale: 0.97 }] },
  ctaDisabled: { opacity: 0.45 },
  ctaText: { fontSize: 26 },
  field: {
    minHeight: 110,
    borderRadius: 16,
    padding: 14,
    backgroundColor: FIELD_BG,
    color: CARD_TEXT,
    fontSize: 16,
    textAlignVertical: "top",
  },
  thanksIcon: { alignSelf: "center" },
});
