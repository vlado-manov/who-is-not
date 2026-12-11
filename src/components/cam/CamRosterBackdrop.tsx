// src/components/cam/CamRosterBackdrop.tsx
import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

/**
 * Colour moods the background slowly cross-fades through, in a loop (same idea
 * as the profile screen's background), in deep night tones of our violet,
 * magenta and orange so the player photos stay the brightest thing.
 */
const PHASES = [
  ["rgba(76,29,149,0.72)", "rgba(46,16,101,0.78)", "rgba(24,10,52,0.85)"],
  ["rgba(126,34,206,0.66)", "rgba(76,29,149,0.74)", "rgba(30,12,60,0.85)"],
  ["rgba(157,23,77,0.62)", "rgba(91,33,182,0.7)", "rgba(28,10,50,0.85)"],
  ["rgba(194,65,12,0.5)", "rgba(136,19,55,0.66)", "rgba(36,12,56,0.86)"],
  ["rgba(109,40,217,0.66)", "rgba(157,23,77,0.6)", "rgba(26,10,48,0.86)"],
] as const;
const N = PHASES.length;
const CYCLE_MS = N * 7500;

/** Little lights rising from the bottom, in our colours. */
const BUBBLES = [
  { left: "6%", size: 18, dur: 7600, delay: 0, opacity: 0.42, color: "#F19320" },
  { left: "18%", size: 9, dur: 5200, delay: 2200, opacity: 0.5, color: "#FFC58A" },
  { left: "31%", size: 14, dur: 9800, delay: 5200, opacity: 0.32, color: "#C084FC" },
  { left: "44%", size: 7, dur: 4400, delay: 1300, opacity: 0.55, color: "#F9A8D4" },
  { left: "57%", size: 16, dur: 8200, delay: 3600, opacity: 0.38, color: "#A855F7" },
  { left: "69%", size: 8, dur: 4800, delay: 6100, opacity: 0.5, color: "#FDBA74" },
  { left: "80%", size: 12, dur: 6600, delay: 900, opacity: 0.42, color: "#EC4899" },
  { left: "91%", size: 6, dur: 3900, delay: 4700, opacity: 0.55, color: "#E9D5FF" },
] as const;

/** One clock for every mount: the backdrop comes and goes between phases and
 *  the colours carry on where they were instead of starting over. */
const T0 = Date.now();

function Bubble({ left, size, dur, delay, opacity, color }: (typeof BUBBLES)[number]) {
  const { height } = useWindowDimensions();
  const posY = useRef(new Animated.Value(0)).current;
  const alpha = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let stopped = false;
    const run = () => {
      if (stopped) return;
      posY.setValue(0);
      alpha.setValue(0);
      Animated.parallel([
        Animated.timing(posY, {
          toValue: -(height + size * 2),
          duration: dur,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        // Fades in, glows, fades out before the top: the loop never pops.
        Animated.sequence([
          Animated.timing(alpha, { toValue: opacity, duration: dur * 0.12, useNativeDriver: true }),
          Animated.timing(alpha, { toValue: opacity * 0.7, duration: dur * 0.68, useNativeDriver: true }),
          Animated.timing(alpha, { toValue: 0, duration: dur * 0.2, useNativeDriver: true }),
        ]),
      ]).start(({ finished }) => finished && run());
    };
    const t = setTimeout(run, delay);
    return () => {
      stopped = true;
      clearTimeout(t);
      posY.stopAnimation();
      alpha.stopAnimation();
    };
  }, [height, size, dur, delay, opacity, posY, alpha]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        bottom: -size,
        left: left as `${number}%`,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: alpha,
        transform: [{ translateY: posY }],
      }}
    />
  );
}

/** Behind the player cards (TikTok mode): slowly shifting colours and rising lights. */
export default function CamRosterBackdrop() {
  const cycle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Start where the shared clock is, finish that lap, then loop whole laps.
    const at = ((Date.now() - T0) % CYCLE_MS) / CYCLE_MS;
    cycle.setValue(at * N);
    let loop: Animated.CompositeAnimation | null = null;
    const first = Animated.timing(cycle, {
      toValue: N,
      duration: (1 - at) * CYCLE_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    first.start(({ finished }) => {
      if (!finished) return;
      cycle.setValue(0);
      loop = Animated.loop(
        Animated.timing(cycle, {
          toValue: N,
          duration: CYCLE_MS,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      loop.start();
    });
    return () => {
      first.stop();
      loop?.stop();
    };
  }, [cycle]);

  // Each mood is fully on at its own point of the lap and fades into the next;
  // the last one fades back into the first, so the lap joins up seamlessly.
  const phaseOpacity = (i: number) => {
    const half = 0.88;
    if (i === 0) {
      return cycle.interpolate({
        inputRange: [0, half, N - half, N],
        outputRange: [1, 0, 0, 1],
        extrapolate: "clamp",
      });
    }
    return cycle.interpolate({
      inputRange: [Math.max(0, i - half), i, Math.min(N, i + half)],
      outputRange: [0, 1, 0],
      extrapolate: "clamp",
    });
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={["#120A24", "#0D0719", "#0A0614"]} style={StyleSheet.absoluteFill} />
      {PHASES.map((colors, i) => (
        <Animated.View key={i} style={[StyleSheet.absoluteFill, { opacity: phaseOpacity(i) }]}>
          <LinearGradient colors={[...colors]} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ))}
      <LinearGradient
        colors={["transparent", "rgba(241,147,32,0.08)", "transparent"]}
        start={{ x: 0.5, y: 0.12 }}
        end={{ x: 0.5, y: 0.88 }}
        style={StyleSheet.absoluteFill}
      />
      {BUBBLES.map((b, i) => (
        <Bubble key={i} {...b} />
      ))}
    </View>
  );
}
