import React, { useEffect, useMemo } from "react";
import { ImageBackground, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Canvas,
  Circle,
  LinearGradient,
  Path,
  RadialGradient,
  Skia,
  vec,
  type SkPath,
} from "@shopify/react-native-skia";
import {
  Easing,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { backgrounds } from "../../../assets/backgrounds";
import { createScaledStyles } from "../../utils/scale";

const BONE = "rgba(255,255,255,0.09)";
const BONE_EDGE = "rgba(255,255,255,0.07)";
const SHINE = ["rgba(255,255,255,0)", "rgba(255,255,255,0.26)", "rgba(255,255,255,0)"];
const SWEEP_MS = 1500;

type Layout = { bones: SkPath; hero: SkPath; glow: { x: number; y: number; r: number } };

/**
 * Skeleton of the hero picker while heroes and pictures load: the title, a
 * hero silhouette with its quote bubble and side arrows, the name plate, the
 * page dots and the footer (name field + button), all in soft glass shapes.
 * One diagonal light sweeps across every shape at once and the hero's halo
 * breathes behind it.
 */
export default function HeroPickerLoadingOverlay() {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const { bones, hero, glow } = useMemo<Layout>(() => {
    const cx = W / 2;
    const rr = (x: number, y: number, w: number, h: number, r: number) =>
      ({ rect: { x, y, width: w, height: h }, rx: r, ry: r });
    const b = Skia.PathBuilder.Make();

    // Header: "Player 1" + the title under it.
    b.addRRect(rr(cx - W * 0.19, 88, W * 0.38, 18, 9));
    b.addRRect(rr(cx - W * 0.29, 118, W * 0.58, 34, 17));

    // Hero area.
    const top = Math.max(190, H * 0.25);
    const heroH = H * 0.36;
    const r = Math.min(W * 0.1, H * 0.055);
    const bottom = top + heroH;

    // Quote bubble next to the head, the two arrows at the sides.
    const qx = Math.min(cx + r + 12, W - 24 - W * 0.3);
    b.addRRect(rr(qx, top - 14, W * 0.3, 44, 22));
    b.addCircle(32, top + heroH * 0.5, 20);
    b.addCircle(W - 32, top + heroH * 0.5, 20);

    // Name plate + page dots under the hero.
    const plateY = bottom + 18;
    b.addRRect(rr(cx - W * 0.26, plateY, W * 0.52, 44, 22));
    for (let i = -2; i <= 2; i++) b.addCircle(cx + i * 16, plateY + 66, i === 0 ? 5 : 4);

    // Footer: name field and the big button.
    const footBottom = H - insets.bottom - 40;
    b.addRRect(rr(48, footBottom - 136, W - 96, 56, 18));
    b.addRRect(rr(48, footBottom - 64, W - 96, 60, 30));

    // The hero: a head and rounded shoulders.
    const sw = r * 2.5;
    const y0 = top + r * 2 + 10;
    const h = Skia.PathBuilder.Make()
      .addCircle(cx, top + r, r)
      .moveTo(cx - sw * 0.5, y0)
      .cubicTo(cx - sw * 0.95, y0 + 4, cx - sw, y0 + r * 0.8, cx - sw, y0 + r * 1.4)
      .lineTo(cx - sw * 0.86, bottom - 18)
      .quadTo(cx - sw * 0.86, bottom, cx - sw * 0.62, bottom)
      .lineTo(cx + sw * 0.62, bottom)
      .quadTo(cx + sw * 0.86, bottom, cx + sw * 0.86, bottom - 18)
      .lineTo(cx + sw, y0 + r * 1.4)
      .cubicTo(cx + sw, y0 + r * 0.8, cx + sw * 0.95, y0 + 4, cx + sw * 0.5, y0)
      .close();

    return { bones: b.build(), hero: h.build(), glow: { x: cx, y: top + heroH * 0.45, r: W * 0.55 } };
  }, [W, H, insets.bottom]);

  // Light sweep, left to right, on a loop.
  const sweep = useSharedValue(0);
  const breathe = useSharedValue(0);
  useEffect(() => {
    sweep.value = withRepeat(
      withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
    breathe.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
  }, [sweep, breathe]);

  const band = W * 0.7;
  const start = useDerivedValue(() => {
    const x = -band + sweep.value * (W + band * 2);
    return vec(x - band, 0);
  });
  const end = useDerivedValue(() => {
    const x = -band + sweep.value * (W + band * 2);
    return vec(x, H * 0.35);
  });
  const glowOpacity = useDerivedValue(() => 0.35 + breathe.value * 0.4);

  return (
    <ImageBackground source={backgrounds.bg024} resizeMode="cover" style={styles.root}>
      <View style={[StyleSheet.absoluteFill, styles.dim]} />
      <Canvas style={StyleSheet.absoluteFill}>
        {/* Halo behind the hero. */}
        <Circle cx={glow.x} cy={glow.y} r={glow.r} opacity={glowOpacity}>
          <RadialGradient
            c={vec(glow.x, glow.y)}
            r={glow.r}
            colors={["rgba(180,120,255,0.45)", "rgba(120,80,255,0.12)", "rgba(120,80,255,0)"]}
            positions={[0, 0.45, 1]}
          />
        </Circle>

        {/* Shapes. */}
        <Path path={bones} color={BONE} />
        <Path path={bones} color={BONE_EDGE} style="stroke" strokeWidth={1} />
        <Path path={hero} color="rgba(255,255,255,0.12)" />

        {/* One sweep of light over all of them. */}
        <Path path={bones}>
          <LinearGradient start={start} end={end} colors={SHINE} />
        </Path>
        <Path path={hero}>
          <LinearGradient start={start} end={end} colors={SHINE} />
        </Path>
      </Canvas>
    </ImageBackground>
  );
}

const styles = createScaledStyles({
  root: {
    flex: 1,
    backgroundColor: "#0f0f0f",
  },
  dim: {
    backgroundColor: "rgba(6,4,14,0.72)",
  },
});
