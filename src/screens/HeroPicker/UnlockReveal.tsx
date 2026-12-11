// src/screens/HeroPicker/UnlockReveal.tsx
import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import AudioManager from "../../utils/audioManager";
import { createScaledStyles, scaleOnce } from "../../utils/scale";

type Props = {
  /** The moment the shackle snaps open: reveal the hero, start the celebration. */
  onOpen: () => void;
  /** Everything has faded; the overlay can go. */
  onDone: () => void;
};

/** Timeline, in ms from the start. */
const T = {
  enter: 360,
  charge: 520,
  /** From the click until the padlock has flown off. */
  outro: 900,
};
const SPARKS = 14;
const RAYS = 12;
const GOLD = "#FFD966";
const GOLD_DEEP = "#E8A317";
const GOLD_DARK = "#9A6206";

/**
 * Unlocking a hero or outfit: a gold padlock drops in over the silhouette
 * (nothing dims the hero), shakes as its keyhole charges with light, and its
 * shackle snaps open with a shockwave, light rays and sparks; then it floats
 * away while the hero is revealed. Everything runs on the native driver.
 */
export default function UnlockReveal({ onOpen, onDone }: Props) {
  const enter = useRef(new Animated.Value(0)).current;
  const wiggle = useRef(new Animated.Value(0)).current;
  const charge = useRef(new Animated.Value(0)).current;
  const shackle = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const rays = useRef(new Animated.Value(0)).current;
  const leave = useRef(new Animated.Value(0)).current;

  const callbacks = useRef({ onOpen, onDone });
  callbacks.current = { onOpen, onDone };

  useEffect(() => {
    const native = { useNativeDriver: true } as const;
    const timing = (v: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(v, { toValue, duration, easing, ...native });

    const intro = Animated.parallel([
      Animated.spring(enter, { toValue: 1, speed: 14, bounciness: 11, ...native }),
      // Charging: the keyhole fills with light while the lock rattles.
      Animated.sequence([
        Animated.delay(T.enter - 120),
        Animated.parallel([
          timing(charge, 1, T.charge, Easing.in(Easing.quad)),
          Animated.sequence(
            [-1, 1, -0.8, 0.8, -0.5, 0.5, 0].map((toValue) =>
              timing(wiggle, toValue, T.charge / 7, Easing.inOut(Easing.quad)),
            ),
          ),
        ]),
      ]),
    ]);

    let cancelled = false;
    intro.start(({ finished }) => {
      if (!finished || cancelled) return;
      // The click.
      AudioManager.playUnlockClick();
      callbacks.current.onOpen();
      Animated.parallel([
        Animated.spring(shackle, { toValue: 1, speed: 22, bounciness: 9, ...native }),
        Animated.sequence([timing(pop, 1, 110), timing(pop, 0, 260, Easing.out(Easing.back(2)))]),
        timing(burst, 1, 650, Easing.out(Easing.quad)),
        timing(rays, 1, 1300, Easing.out(Easing.quad)),
        Animated.sequence([Animated.delay(380), timing(leave, 1, T.outro - 380, Easing.in(Easing.cubic))]),
      ]).start(() => {
        if (!cancelled) callbacks.current.onDone();
      });
    });
    return () => {
      cancelled = true;
      intro.stop();
    };
    // Plays once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sparks = useMemo(
    () =>
      Array.from({ length: SPARKS }, (_, i) => {
        const angle = (i / SPARKS) * Math.PI * 2 + (i % 2 ? 0.18 : 0);
        const distance = scaleOnce(110 + (i % 3) * 34);
        return { dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance, size: scaleOnce(5 + (i % 3) * 2) };
      }),
    [],
  );

  const lockScale = Animated.multiply(
    enter.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
    Animated.add(
      pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }),
      leave.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] }),
    ),
  );

  return (
    <View pointerEvents="none" style={styles.root}>
      {/* Light rays turning slowly behind the lock after the click. */}
      <Animated.View
        style={[
          styles.center,
          {
            opacity: rays.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 0.9, 0.5, 0] }),
            transform: [
              { rotate: rays.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "40deg"] }) },
              { scale: rays.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.25] }) },
            ],
          },
        ]}
      >
        {Array.from({ length: RAYS }, (_, i) => (
          <View
            key={i}
            style={[styles.rayArm, { transform: [{ rotate: `${(i * 360) / RAYS}deg` }] }]}
          >
            <LinearGradient
              colors={["rgba(255,236,170,0)", "rgba(255,236,170,0.85)"]}
              style={styles.ray}
            />
          </View>
        ))}
      </Animated.View>

      {/* Shockwave ring. */}
      <Animated.View
        style={[
          styles.center,
          styles.ring,
          {
            opacity: burst.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 0] }),
            transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.5, 3.2] }) }],
          },
        ]}
      />

      {/* Sparks flying out. */}
      {sparks.map((s, i) => (
        <Animated.View
          key={i}
          style={[
            styles.center,
            {
              width: s.size,
              height: s.size,
              borderRadius: s.size / 2,
              backgroundColor: i % 3 === 0 ? "#FFFFFF" : GOLD,
              opacity: burst.interpolate({ inputRange: [0, 0.05, 0.75, 1], outputRange: [0, 1, 0.8, 0] }),
              transform: [
                { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, s.dx] }) },
                { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, s.dy + 30] }) },
                { scale: burst.interpolate({ inputRange: [0, 1], outputRange: [1.4, 0.4] }) },
              ],
            },
          ]}
        />
      ))}

      {/* The padlock. */}
      <Animated.View
        style={[
          styles.lock,
          {
            opacity: Animated.multiply(
              enter.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
              leave.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            ),
            transform: [
              { translateY: leave.interpolate({ inputRange: [0, 1], outputRange: [0, -90] }) },
              { rotate: wiggle.interpolate({ inputRange: [-1, 1], outputRange: ["-9deg", "9deg"] }) },
              { scale: lockScale },
            ],
          },
        ]}
      >
        {/* Shackle: lifts and swings open around its right leg. */}
        <Animated.View
          style={[
            styles.shackle,
            {
              transform: [
                { translateY: shackle.interpolate({ inputRange: [0, 1], outputRange: [0, -16] }) },
                { rotate: shackle.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-32deg"] }) },
              ],
            },
          ]}
        />
        <LinearGradient
          colors={[GOLD, GOLD_DEEP, GOLD_DARK]}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={styles.body}
        >
          <View style={styles.bodyShine} />
          {/* Keyhole, filling with light as it charges. */}
          <View style={styles.keyhole}>
            <View style={styles.keyholeTop} />
            <View style={styles.keyholeStem} />
            <Animated.View style={[styles.keyholeLight, { opacity: charge }]}>
              <View style={[styles.keyholeTop, styles.lit]} />
              <View style={[styles.keyholeStem, styles.lit]} />
            </Animated.View>
          </View>
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

const LOCK_W = 92;
const BODY_H = 76;
const SHACKLE_W = 60;
const SHACKLE_H = 58;
const SHACKLE_T = scaleOnce(11);
const RING = 120;
const RAY_LEN = 170;

const styles = createScaledStyles({
  root: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  center: { position: "absolute", alignItems: "center", justifyContent: "center" },
  ring: {
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 4,
    borderColor: "#FFF4CC",
  },
  rayArm: {
    position: "absolute",
    width: 14,
    height: RAY_LEN * 2,
    alignItems: "center",
  },
  ray: { width: 14, height: RAY_LEN, borderRadius: 7 },
  lock: { width: LOCK_W, alignItems: "center" },
  shackle: {
    width: SHACKLE_W,
    height: SHACKLE_H,
    marginBottom: -SHACKLE_H / 2.4,
    borderWidth: SHACKLE_T,
    borderBottomWidth: 0,
    borderColor: "#D9DCE3",
    borderTopLeftRadius: SHACKLE_W / 2,
    borderTopRightRadius: SHACKLE_W / 2,
    // Swings around its right leg.
    transformOrigin: "right bottom",
  },
  body: {
    width: LOCK_W,
    height: BODY_H,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(255,244,204,0.9)",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  bodyShine: {
    position: "absolute",
    top: 6,
    left: 8,
    right: 8,
    height: 18,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  keyhole: { alignItems: "center", marginTop: 8 },
  keyholeTop: { width: 18, height: 18, borderRadius: 9, backgroundColor: "#4A2C02" },
  keyholeStem: {
    width: 9,
    height: 16,
    marginTop: -4,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: "#4A2C02",
  },
  keyholeLight: { ...StyleSheet.absoluteFill, alignItems: "center" },
  lit: { backgroundColor: "#FFF8DD", shadowColor: "#FFF", shadowOpacity: 1, shadowRadius: 8 },
});
