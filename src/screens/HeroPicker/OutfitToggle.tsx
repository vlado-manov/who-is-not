// src/screens/HeroPicker/OutfitToggle.tsx
import React, { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";

import AudioManager from "../../utils/audioManager";
import { useScale, useScaledStyles } from "../../utils/scale";

type Props = {
  /** 0 = the hero's classic look, 1.. = its skins. */
  index: number;
  total: number;
  /** The look on screen is locked (a small padlock on the button). */
  locked: boolean;
  onPress: () => void;
};

const SIZE = 58;
/** Every few seconds the button wiggles so it is noticed. */
const WIGGLE_EVERY_MS = 3200;

/**
 * Next to a hero that has skins, at head height: a glossy candy button that
 * switches to the next look, with a "1/2" counter badge and dots for the looks.
 */
export default function OutfitToggle({ index, total, locked, onPress }: Props) {
  const { t } = useTranslation();
  const { sz } = useScale();
  const styles = useScaledStyles(baseStyles);
  const pop = useRef(new Animated.Value(1)).current;
  const wiggle = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const wiggleLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(WIGGLE_EVERY_MS),
        ...[1, -1, 0.7, -0.7, 0].map((toValue) =>
          Animated.timing(wiggle, { toValue, duration: 90, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ),
      ]),
    );
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 1100, useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: 1100, useNativeDriver: true }),
      ]),
    );
    wiggleLoop.start();
    glowLoop.start();
    return () => {
      wiggleLoop.stop();
      glowLoop.stop();
    };
  }, [glow, wiggle]);

  const press = () => {
    AudioManager.playSwoosh();
    Animated.sequence([
      Animated.timing(pop, { toValue: 0.8, duration: 80, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, speed: 18, bounciness: 16, useNativeDriver: true }),
    ]).start();
    onPress();
  };

  return (
    <View style={styles.root}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("hero_picker_outfit_a11y")}
        accessibilityValue={{ text: t("hero_picker_outfit_counter", { current: index + 1, total }) }}
        hitSlop={sz(10)}
        onPress={press}
      >
        {/* Soft pulsing halo behind the button. */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.halo,
            {
              opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.85] }),
              transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.button,
            {
              transform: [
                { scale: pop },
                { rotate: wiggle.interpolate({ inputRange: [-1, 1], outputRange: ["-12deg", "12deg"] }) },
              ],
            },
          ]}
        >
          <LinearGradient
            colors={["#FF7AD9", "#A24BFF", "#5B3CFF"]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.fill}
          >
            <View pointerEvents="none" style={styles.shine} />
            <Ionicons name="shirt" size={sz(28)} color="#FFFFFF" style={styles.icon} />
          </LinearGradient>
          {/* Which look of how many. */}
          <View style={styles.counter}>
            <Text style={styles.counterText} maxFontSizeMultiplier={1}>
              {index + 1}/{total}
            </Text>
          </View>
          {locked ? (
            <View style={styles.lockDot}>
              <Ionicons name="lock-closed" size={sz(11)} color="#3A2400" />
            </View>
          ) : null}
        </Animated.View>
      </Pressable>
      <View style={styles.dots}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.dot, i === index && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  root: {
    alignItems: "center",
    gap: 7,
  },
  halo: {
    position: "absolute",
    top: -6,
    left: -6,
    width: SIZE + 12,
    height: SIZE + 12,
    borderRadius: (SIZE + 12) / 2,
    backgroundColor: "rgba(200,90,255,0.45)",
  },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    boxShadow: "0px 4px 0px #4A1E9E, 0px 0px 16px rgba(190,80,255,0.7)",
  },
  fill: {
    flex: 1,
    borderRadius: SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  shine: {
    position: "absolute",
    top: 3,
    left: 9,
    right: 9,
    height: "40%",
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  icon: {
    textShadowColor: "rgba(0,0,0,0.3)",
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 2,
  },
  counter: {
    position: "absolute",
    top: -8,
    right: -10,
    minWidth: 30,
    paddingHorizontal: 5,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFD60A",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  counterText: {
    color: "#3A1A00",
    fontFamily: "Onest-Bold",
    fontSize: 11,
  },
  lockDot: {
    position: "absolute",
    left: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFD966",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  dots: {
    flexDirection: "row",
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.45)",
  },
  dotOn: {
    width: 14,
    backgroundColor: "#FFFFFF",
  },
});
