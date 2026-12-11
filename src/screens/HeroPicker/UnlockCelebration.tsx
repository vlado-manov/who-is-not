// src/screens/HeroPicker/UnlockCelebration.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  ImageSourcePropType,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import type { ViewInstance } from "react-native";
import { Canvas, Circle, Group, Path, RadialGradient, Skia, vec } from "@shopify/react-native-skia";

import AppImage from "../../components/AppImage";
import AudioManager from "../../utils/audioManager";
import UnlockReveal from "./UnlockReveal";
import { scaleOnce } from "../../utils/scale";
import { createScaledStyles } from "../../utils/scale";

/** A box in window coordinates. */
export type UnlockTarget = { x: number; y: number; w: number; h: number };

type Props = {
  /** The hero (or outfit) picture that was unlocked. */
  image: ImageSourcePropType;
  /** Where the picture sits on the picker's stage: the hero flies back onto it.
   *  Without it the layer just fades. */
  target?: UnlockTarget | null;
  /** The padlock has opened: start the confetti. */
  onOpen: () => void;
  /** Everything has faded; remove the layer. */
  onDone: () => void;
};

const SILHOUETTE = "#1C1430";
const RAYS = 18;
/** How long the coloured hero stays in the light before it heads back. */
const HOLD_MS = 1100;
/** The flight back onto the stage while the dim and the light fade away. */
const LAND_MS = 620;

/**
 * Buying a hero or outfit in the hero picker: the screen dims, the hero
 * appears big as a silhouette, the padlock opens over it, and at that moment a
 * blue-violet sunburst with a glowing core and sparkles bursts out behind the
 * hero while it takes its colour. Then the layer fades away.
 */
export default function UnlockCelebration({ image, target, onOpen, onDone }: Props) {
  const { width, height } = useWindowDimensions();
  const heroSize = Math.min(width * 0.78, scaleOnce(360));
  const burst = Math.max(width, height) * 1.15;

  // With a target, the big picture has the stage box's shape, only k times
  // larger, so landing is a plain translate + scale that ends pixel-exact.
  const k = target ? Math.min((width * 0.86) / target.w, (height * 0.62) / target.h) : 1;
  const boxW = target ? target.w * k : heroSize;
  const boxH = target ? target.h * k : heroSize;
  const rootRef = useRef<ViewInstance>(null);
  const [flight, setFlight] = useState({ dx: 0, dy: 0 });
  const land = useRef(new Animated.Value(0)).current;

  const dim = useRef(new Animated.Value(0)).current;
  const heroIn = useRef(new Animated.Value(0)).current;
  const light = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const color = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(0)).current;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(dim, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.spring(heroIn, { toValue: 1, speed: 12, bounciness: 8, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 14000, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [dim, heroIn, spin]);

  const onLockOpen = () => {
    AudioManager.playUnlockReveal();
    onOpen();
    Animated.parallel([
      Animated.timing(light, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(color, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(pop, { toValue: 1, duration: 140, useNativeDriver: true }),
        Animated.spring(pop, { toValue: 0, speed: 14, bounciness: 12, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(HOLD_MS),
        target
          ? Animated.timing(land, { toValue: 1, duration: LAND_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: true })
          : Animated.timing(out, { toValue: 1, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    ]).start(() => doneRef.current());
  };

  // From the centre of this layer to the centre of the stage picture.
  useEffect(() => {
    if (!target) return;
    rootRef.current?.measureInWindow((ox, oy) => {
      setFlight({
        dx: target.x + target.w / 2 - (ox + width / 2),
        dy: target.y + target.h / 2 - (oy + height / 2),
      });
    });
  }, [target, width, height]);

  // Sunburst: wedges from the centre, alternating blue and violet, each fading out.
  const wedges = useMemo(() => {
    const c = burst / 2;
    const r = burst / 2;
    const half = Math.PI / RAYS / 2.2;
    return Array.from({ length: RAYS }, (_, i) => {
      const a = (i / RAYS) * Math.PI * 2;
      const p = Skia.PathBuilder.Make()
        .moveTo(c, c)
        .lineTo(c + Math.cos(a - half) * r, c + Math.sin(a - half) * r)
        .lineTo(c + Math.cos(a + half) * r, c + Math.sin(a + half) * r)
        .close()
        .build();
      return { path: p, blue: i % 2 === 0 };
    });
  }, [burst]);

  const fadeOut = out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  // While landing: the dim, the burst and the sparkles go first, the hero last.
  const landFade = land.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0.15, 0] });

  return (
    <Animated.View
      ref={rootRef}
      pointerEvents="auto"
      style={[styles.root, { width, height, opacity: fadeOut }]}
    >
      {/* The overlay over the whole picker. */}
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.dim, { opacity: Animated.multiply(dim, landFade) }]}
      />

      {/* Sunburst + glowing core, turning slowly. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.burst,
          {
            width: burst,
            height: burst,
            opacity: Animated.multiply(light, landFade),
            transform: [
              { rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) },
              { scale: light.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
            ],
          },
        ]}
      >
        <Canvas style={{ width: burst, height: burst }}>
          <Group>
            {wedges.map((w, i) => (
              <Path key={i} path={w.path}>
                <RadialGradient
                  c={vec(burst / 2, burst / 2)}
                  r={burst / 2}
                  colors={
                    w.blue
                      ? ["rgba(90,170,255,0.95)", "rgba(70,120,255,0.45)", "rgba(70,120,255,0)"]
                      : ["rgba(190,90,255,0.95)", "rgba(150,70,255,0.45)", "rgba(150,70,255,0)"]
                  }
                  positions={[0, 0.45, 1]}
                />
              </Path>
            ))}
          </Group>
          <Circle cx={burst / 2} cy={burst / 2} r={burst * 0.28}>
            <RadialGradient
              c={vec(burst / 2, burst / 2)}
              r={burst * 0.28}
              colors={["rgba(255,236,255,0.95)", "rgba(200,120,255,0.55)", "rgba(120,80,255,0)"]}
              positions={[0, 0.35, 1]}
            />
          </Circle>
        </Canvas>
      </Animated.View>

      <Sparkles visible={Animated.multiply(light, landFade)} size={heroSize * 1.5} />

      {/* The hero: silhouette first, then in colour. */}
      <Animated.View
        style={{
          width: boxW,
          height: boxH,
          transform: [
            { translateX: land.interpolate({ inputRange: [0, 1], outputRange: [0, flight.dx] }) },
            { translateY: land.interpolate({ inputRange: [0, 1], outputRange: [0, flight.dy] }) },
            { scale: Animated.multiply(
                Animated.add(
                  heroIn.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
                  pop.interpolate({ inputRange: [0, 1], outputRange: [0, 0.1] }),
                ),
                land.interpolate({ inputRange: [0, 1], outputRange: [1, 1 / k] }),
              ) },
          ],
          opacity: heroIn,
        }}
      >
        <AppImage source={image} contentFit="contain" style={StyleSheet.absoluteFill} />
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: color.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}
        >
          <AppImage source={image} contentFit="contain" tintColor={SILHOUETTE} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <UnlockReveal onOpen={onLockOpen} onDone={() => {}} />
      </Animated.View>
    </Animated.View>
  );
}

const SPARKLES = 14;

/** Little stars twinkling around the hero once the light is on. */
function Sparkles({ visible, size }: { visible: Animated.Value | Animated.AnimatedMultiplication; size: number }) {
  const twinkle = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkle, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(twinkle, { toValue: 0, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [twinkle]);

  const spots = useMemo(
    () =>
      Array.from({ length: SPARKLES }, (_, i) => {
        const a = (i / SPARKLES) * Math.PI * 2 + (i % 3) * 0.3;
        const d = size * (0.32 + (i % 4) * 0.06);
        return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 6 + (i % 3) * 4, odd: i % 2 === 1 };
      }),
    [size],
  );

  return (
    <Animated.View pointerEvents="none" style={[styles.center, { opacity: visible }]}>
      {spots.map((p, i) => (
        <Animated.View
          key={i}
          style={[
            styles.sparkle,
            {
              width: p.s,
              height: p.s,
              borderRadius: p.s / 2,
              backgroundColor: p.odd ? "#FFFFFF" : "#FFE27A",
              transform: [
                { translateX: p.x },
                { translateY: p.y },
                { scale: twinkle.interpolate({ inputRange: [0, 1], outputRange: p.odd ? [1, 0.4] : [0.4, 1] }) },
              ],
            },
          ]}
        />
      ))}
    </Animated.View>
  );
}

const styles = createScaledStyles({
  // Over the whole screen, under the confetti (999).
  root: {
    position: "absolute",
    top: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 998,
    elevation: 998,
  },
  dim: { backgroundColor: "rgba(6,4,18,0.82)" },
  burst: { position: "absolute" },
  center: { position: "absolute", alignItems: "center", justifyContent: "center" },
  sparkle: { position: "absolute", shadowColor: "#FFF", shadowOpacity: 1, shadowRadius: 6 },
});
