import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  ImageSourcePropType,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useHiddenUnderGameplay } from "../../hooks/useHiddenUnderGameplay";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AppImage from "../AppImage";
import AudioManager from "../../utils/audioManager";
import { useScale, useScaledStyles } from "../../utils/scale";

export type ScreenTopBarVariant = "default" | "soloBackFromCenter";

type Props = {
  /** Kept for callers; the bar uses fixed 16pt gutters. */
  horizontalPadding?: number;
  /** Kept for callers; the buttons have a fixed size. */
  topIconSize?: number;
  /** When false (Welcome / MenuPlay), only the right-hand buttons are shown. */
  showBack?: boolean;
  onSettings: () => void;
  onProfile: () => void;
  onBack?: () => void;
  /** Shows a Store tile on the left (main menu). */
  onStore?: () => void;
  storeAccessibilityLabel?: string;
  /**
   * Main menu layout: the profile button shows this picture in a circle
   * (instead of the person icon) and settings move to the left group.
   */
  profileImage?: ImageSourcePropType | null;
  settingsOnLeft?: boolean;
  /** Kept for callers; no longer used. */
  useExpoImage?: boolean;
  backAccessibilityLabel?: string;
  /** `soloBackFromCenter`: only the back button (no profile / settings). */
  variant?: ScreenTopBarVariant;
};

const BUTTON = 44;
const ICON = 22;
/** The profile picture on the main menu, a little larger than a button. */
const AVATAR = 60;
/** Side gutter and gap under the status bar, shared by every top button. */
export const SCREEN_TOP_BAR_GUTTER = 16;
export const SCREEN_TOP_BAR_TOP_GAP = 6;
const GUTTER = SCREEN_TOP_BAR_GUTTER;
const TOP_GAP = SCREEN_TOP_BAR_TOP_GAP;

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * Colourful "candy" looks for the buttons people should notice: a glossy
 * gradient tile with a white rim, a darker 3D edge and a small idle motion.
 */
export type TopButtonTone = "default" | "settings" | "store" | "dice";

const CANDY: Record<
  Exclude<TopButtonTone, "default">,
  { colors: [string, string]; edge: string; icon: IconName }
> = {
  settings: { colors: ["#4FE0FF", "#2B6BFF"], edge: "#1B3FA8", icon: "settings-sharp" },
  store: { colors: ["#FF6FB1", "#FF8A1F"], edge: "#B83A16", icon: "bag-handle" },
  dice: { colors: ["#9BFF6A", "#15B85A"], edge: "#0C6B33", icon: "dice" },
};

/** How long one full turn takes for the buttons that keep spinning. */
const SPIN_MS: Partial<Record<TopButtonTone, number>> = { settings: 9000, dice: 2400 };

/** A glossy candy tile; the gear turns slowly, the dice keeps rolling, the bag hops now and then. */
function CandyButton({ tone, pressed }: { tone: Exclude<TopButtonTone, "default">; pressed: boolean }) {
  const { sz } = useScale();
  const styles = useScaledStyles(baseStyles);
  const look = CANDY[tone];
  const idle = useRef(new Animated.Value(0)).current;

  // Stopped while the menu sits under a running game (nobody sees it).
  const hidden = useHiddenUnderGameplay();

  useEffect(() => {
    if (hidden) {
      idle.setValue(0);
      return;
    }
    const spinMs = SPIN_MS[tone];
    const loop =
      spinMs
        ? Animated.loop(
            Animated.timing(idle, { toValue: 1, duration: spinMs, easing: Easing.linear, useNativeDriver: true }),
          )
        : Animated.loop(
            Animated.sequence([
              Animated.delay(2600),
              Animated.timing(idle, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
              Animated.spring(idle, { toValue: 0, speed: 16, bounciness: 14, useNativeDriver: true }),
            ]),
          );
    loop.start();
    return () => loop.stop();
  }, [idle, tone, hidden]);

  const iconMotion =
    SPIN_MS[tone]
      ? { transform: [{ rotate: idle.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }
      : {
          transform: [
            { translateY: idle.interpolate({ inputRange: [0, 1], outputRange: [0, -sz(5)] }) },
            { rotate: idle.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-10deg"] }) },
          ],
        };

  return (
    <View style={[styles.candy, { boxShadow: `0px ${sz(pressed ? 1 : 4)}px 0px ${look.edge}` }, pressed && styles.candyPressed]}>
      <LinearGradient colors={look.colors} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.candyFill}>
        {/* Glossy highlight across the top. */}
        <View pointerEvents="none" style={styles.candyShine} />
        <Animated.View style={iconMotion}>
          <Ionicons name={look.icon} size={sz(ICON + 2)} color="#FFFFFF" style={styles.candyIcon} />
        </Animated.View>
      </LinearGradient>
      {tone === "store" ? (
        <View pointerEvents="none" style={styles.candySpark}>
          <Ionicons name="sparkles" size={sz(13)} color="#FFE45C" />
        </View>
      ) : null}
    </View>
  );
}

/**
 * The player's picture on the main menu: the chosen hero's portrait in a
 * circle with a slowly turning candy ring, a white rim, a 3D edge and a small
 * person badge, matching the candy buttons.
 */
function ProfileAvatar({ image, pressed }: { image: ImageSourcePropType; pressed: boolean }) {
  const { sz } = useScale();
  const styles = useScaledStyles(baseStyles);
  const spin = useRef(new Animated.Value(0)).current;
  // Stopped while the menu sits under a running game (nobody sees it).
  const hidden = useHiddenUnderGameplay();
  useEffect(() => {
    if (hidden) {
      spin.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 6000, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin, hidden]);

  return (
    <View style={[styles.avatarWrap, pressed && styles.candyPressed]}>
      {/* The ring: a gradient disc turning behind the picture. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.avatarRing,
          { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] },
        ]}
      >
        <LinearGradient
          colors={["#FF4FA3", "#FF8A1F", "#FFD23F", "#FF4FA3"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <View style={styles.avatarCircle}>
        <AppImage
          source={image}
          contentFit="cover"
          // Hero portraits are tall: keep the face, not the chest.
          contentPosition="top"
          style={styles.avatarImage}
        />
        <View pointerEvents="none" style={styles.avatarShine} />
      </View>
      <View pointerEvents="none" style={styles.avatarBadge}>
        <Ionicons name="person" size={sz(11)} color="#FFFFFF" />
      </View>
    </View>
  );
}

/** One top-bar button: a rounded dark tile with a white icon, or a candy tile. */
export function ScreenTopButton({
  icon,
  label,
  onPress,
  tone = "default",
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: TopButtonTone;
}) {
  const [pressed, setPressed] = useState(false);
  const { sz } = useScale();
  const styles = useScaledStyles(baseStyles);

  if (tone !== "default") {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={8}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        onPress={() => {
          AudioManager.playButtonClick();
          onPress();
        }}
      >
        <CandyButton tone={tone} pressed={pressed} />
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={() => {
        AudioManager.playButtonClick();
        onPress();
      }}
    >
      {/* Styled on a plain View: the tile must not depend on Pressable's style. */}
      <View style={[styles.button, pressed && styles.pressed]}>
        <Ionicons name={icon} size={sz(ICON)} color="#FFFFFF" />
      </View>
    </Pressable>
  );
}

/**
 * Top row over the game backgrounds, laid out the way most apps do it:
 * back on the left, profile and settings on the right — each in its own
 * rounded tile with clear space between them — just under the status bar.
 */
export default function ScreenTopBar({
  showBack = false,
  onSettings,
  onProfile,
  onBack,
  onStore,
  storeAccessibilityLabel = "Store",
  profileImage,
  settingsOnLeft = false,
  backAccessibilityLabel = "Back",
  variant = "default",
}: Props) {
  const insets = useSafeAreaInsets();
  const { sz } = useScale();
  const styles = useScaledStyles(baseStyles);
  const backOnly = variant === "soloBackFromCenter";
  const [avatarPressed, setAvatarPressed] = useState(false);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.bar, { top: insets.top + sz(TOP_GAP) }]}
    >
      <View style={styles.group}>
        {showBack && onBack && (
          <ScreenTopButton
            icon="chevron-back"
            label={backAccessibilityLabel}
            onPress={onBack}
          />
        )}
        {settingsOnLeft && !backOnly && (
          <ScreenTopButton
            icon="settings-outline"
            label="Settings"
            onPress={onSettings}
            tone="settings"
          />
        )}
        {onStore && (
          <ScreenTopButton
            icon="bag-handle-outline"
            label={storeAccessibilityLabel}
            onPress={onStore}
            tone="store"
          />
        )}
      </View>
      {!backOnly && (
        <View style={styles.group}>
          {profileImage ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Profile"
              hitSlop={8}
              onPressIn={() => setAvatarPressed(true)}
              onPressOut={() => setAvatarPressed(false)}
              onPress={() => {
                AudioManager.playButtonClick();
                onProfile();
              }}
            >
              <ProfileAvatar image={profileImage} pressed={avatarPressed} />
            </Pressable>
          ) : (
            <ScreenTopButton
              icon="person-outline"
              label="Profile"
              onPress={onProfile}
            />
          )}
          {!settingsOnLeft && (
            <ScreenTopButton
              icon="settings-outline"
              label="Settings"
              onPress={onSettings}
              tone="settings"
            />
          )}
        </View>
      )}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 30,
    paddingHorizontal: GUTTER,
    flexDirection: "row",
    // Top-aligned: the large profile picture hangs below the row of buttons.
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  group: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  button: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  avatarWrap: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 4px 0px rgba(120,30,60,0.55), 0px 0px 14px rgba(255,120,80,0.45)",
  },
  avatarRing: {
    position: "absolute",
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    overflow: "hidden",
  },
  avatarCircle: {
    width: AVATAR - 8,
    height: AVATAR - 8,
    borderRadius: (AVATAR - 8) / 2,
    borderWidth: 2.5,
    borderColor: "#FFFFFF",
    overflow: "hidden",
    backgroundColor: "#2A1A4A",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarShine: {
    position: "absolute",
    top: 2,
    left: 8,
    right: 8,
    height: "34%",
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  avatarBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2B6BFF",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.94 }],
  },
  candy: {
    width: BUTTON + 4,
    height: BUTTON + 4,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: "#FFFFFF",
    marginBottom: 4,
  },
  candyPressed: {
    transform: [{ translateY: 3 }, { scale: 0.96 }],
  },
  candyFill: {
    flex: 1,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  candyShine: {
    position: "absolute",
    top: 2,
    left: 5,
    right: 5,
    height: "42%",
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.32)",
  },
  candyIcon: {
    textShadowColor: "rgba(0,0,0,0.25)",
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 2,
  },
  candySpark: {
    position: "absolute",
    top: -7,
    right: -7,
  },
});
