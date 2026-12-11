// src/components/WebtzarIntro.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import {
  Canvas,
  Circle,
  PaintStyle,
  Picture,
  RadialGradient,
  Rect,
  Skia,
  createPicture,
  vec,
  type SkCanvas,
} from "@shopify/react-native-skia";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

/**
 * The Webtzar studio intro (from the webtzar.com loading screen), played like a
 * cartoon: on a deep blue, the logo's orange gem turns and hops like a ball while
 * the app loads; once `ready`, the logo's pieces bounce in, the gem lands on the
 * logo with a boing and "powered by" / "webtzar studio" pop up. Then the logo is
 * sucked away into the middle and a round hole opens there onto the screen
 * underneath: `onReveal` fires when that starts (mount the next screen under
 * this one), `onDone` when the hole has opened all the way.
 *
 * With `assembled` the logo is shown already put together, the gem turning
 * slowly on top of it (no timeline, no `onDone`).
 *
 * The pieces are small bundled webp files (@3x of the biggest size they are
 * shown at), so there is nothing to download; the gem is drawn live with Skia
 * on the UI thread, so it keeps turning smoothly while JS is busy loading.
 */

const LOGO_LEFT = require("../../assets/images/webtzar/logo-left.webp");
const LOGO_RIGHT = require("../../assets/images/webtzar/logo-right.webp");
const LOGO_Y = require("../../assets/images/webtzar/logo-y.webp");

export const WEBTZAR_BG = "#0b1830";

// The logo's pieces in its design px: [centre x, centre y, width, height].
const PART_LEFT = [574.13, 380.98, 169.4, 293.25] as const;
const PART_RIGHT = [939.33, 380.68, 168.79, 292.65] as const;
const PART_Y = [756.88, 443.98, 322.4, 397.68] as const;
const PART_GEM = [756.27, 203.69, 119.61, 134.18] as const;
const LOGO_X0 = 489.43;
const LOGO_Y0 = 136.6;
const LOGO_W = 534.3;
const LOGO_H = 506.2;

const MIN_SPIN_MS = 1200;
const SPIN_DEG_PER_MS = 0.32; // ~ a turn a second
const HOVER_SCALE = 1.6;
const HOP_MS = 950;
const HOP_PX = 22;
const LAND_MS = 1100;
// "powered by" sits this far above the logo's top (the gem's tip)
const POWERED_GAP = 34;
// "webtzar studio" under the logo: gap below the logo, line height
const STUDIO_GAP = 14;
const STUDIO_H = 26;
const HOLD_MS = 1700; // from the gem's touchdown to the way out: long enough to read it

type Props = {
  /** Loading is done: assemble the logo, then leave. */
  ready?: boolean;
  /** The way out starts: the next screen can go in under this one. */
  onReveal?: () => void;
  /** The way out is over: unmount. */
  onDone?: () => void;
  /** Show the finished logo right away (gem turning on it). */
  assembled?: boolean;
};

/**
 * The gem: a square bipyramid seen with one equator corner towards us, so face
 * on it is exactly the logo's gem (four facets meeting in the middle). Lit from
 * the top left; each facet's colour comes from how much light it faces, mapped
 * so that at rest the four facets are the logo's own four oranges. Same model as
 * the site's gemDraw (fig/engine.js), in the gem picture's source px (197 x 221).
 */
function drawGem(
  canvas: SkCanvas,
  cx: number,
  cy: number,
  w: number,
  h: number,
  spinDeg: number,
) {
  "worklet";
  const H1 = 102;
  const H2 = 112.5;
  const R = 95.2;
  const CX = 99;
  const CY = 105;
  const sx = w / 197;
  const sy = h / 221;
  const ox = cx - 98.5 * sx; // the gem's box (197 x 221), centred on (cx, cy)
  const oy = cy - 110.5 * sy;

  let l0 = -0.45;
  let l1 = -0.6;
  let l2 = 0.66;
  const ll = Math.hypot(l0, l1, l2);
  l0 /= ll;
  l1 /= ll;
  l2 /= ll;
  let h0 = l0;
  let h1 = l1;
  let h2 = l2 + 1;
  const hl = Math.hypot(h0, h1, h2);
  h0 /= hl;
  h1 /= hl;
  h2 /= hl;

  // light -> colour: the logo's four facets at rest, darker / lighter beyond them
  const RAMP: [number, number, number, number][] = [
    [-1, 150, 52, 8],
    [-0.181, 232, 92, 23],
    [0.366, 245, 132, 63],
    [0.455, 254, 155, 89],
    [0.987, 254, 211, 183],
    [1.2, 255, 240, 228],
  ];
  const col = (t: number) => {
    for (let n = 1; n < RAMP.length; n++) {
      if (t <= RAMP[n][0] || n === RAMP.length - 1) {
        const a = RAMP[n - 1];
        const b = RAMP[n];
        const u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
        return [
          a[1] + (b[1] - a[1]) * u,
          a[2] + (b[2] - a[2]) * u,
          a[3] + (b[3] - a[3]) * u,
        ];
      }
    }
    return [255, 255, 255];
  };

  const a = (spinDeg * Math.PI) / 180;
  const V: number[][] = [
    [0, -H1, 0],
    [0, H2, 0],
  ];
  for (let n = 0; n < 4; n++) {
    const ang = Math.PI / 2 + a + (n * Math.PI) / 2;
    V.push([R * Math.cos(ang), 0, R * Math.sin(ang)]);
  }
  // while it turns it also tips towards us a little; face on, it is upright
  const tip = ((16 * Math.PI) / 180) * Math.abs(Math.sin(a));
  const ct = Math.cos(tip);
  const st = Math.sin(tip);
  for (let n = 0; n < V.length; n++) {
    const v = V[n];
    V[n] = [v[0], v[1] * ct - v[2] * st, v[1] * st + v[2] * ct];
  }
  const pf = (H1 + H2) * 4.2;
  const P = V.map((v) => {
    const f = pf / (pf - v[2]);
    return [ox + (CX + v[0] * f) * sx, oy + (CY + v[1] * f) * sy];
  });

  const fill = Skia.Paint();
  fill.setAntiAlias(true);
  const ridge = Skia.Paint();
  ridge.setAntiAlias(true);
  ridge.setStyle(PaintStyle.Stroke);
  ridge.setStrokeWidth(Math.max(0.6, 0.9 * sx));

  for (let n = 0; n < 4; n++) {
    const e1 = 2 + n;
    const e2 = 2 + ((n + 1) % 4);
    const faces = [
      [0, e2, e1],
      [1, e1, e2],
    ];
    for (let k = 0; k < 2; k++) {
      const fc = faces[k];
      const A = V[fc[0]];
      const B = V[fc[1]];
      const C = V[fc[2]];
      const u0 = B[0] - A[0];
      const u1 = B[1] - A[1];
      const u2 = B[2] - A[2];
      const w0 = C[0] - A[0];
      const w1 = C[1] - A[1];
      const w2 = C[2] - A[2];
      let n0 = u1 * w2 - u2 * w1;
      let n1 = u2 * w0 - u0 * w2;
      let n2 = u0 * w1 - u1 * w0;
      const nl = Math.hypot(n0, n1, n2);
      n0 /= nl;
      n1 /= nl;
      n2 /= nl;
      const cz =
        ((A[0] + B[0] + C[0]) / 3) * n0 +
        ((A[1] + B[1] + C[1]) / 3) * n1 +
        ((A[2] + B[2] + C[2]) / 3) * n2;
      if (cz < 0) {
        n0 = -n0;
        n1 = -n1;
        n2 = -n2;
      }
      if (n2 <= 0.001) continue; // facing away

      const lt = n0 * l0 + n1 * l1 + n2 * l2;
      const sp = Math.pow(Math.max(0, n0 * h0 + n1 * h1 + n2 * h2), 28) * 0.5;
      const c = col(lt).map((v) => Math.round(v + (255 - v) * sp));

      const path = Skia.PathBuilder.Make()
        .moveTo(P[fc[0]][0], P[fc[0]][1])
        .lineTo(P[fc[1]][0], P[fc[1]][1])
        .lineTo(P[fc[2]][0], P[fc[2]][1])
        .close()
        .build();
      fill.setColor(Skia.Color(`rgb(${c[0]},${c[1]},${c[2]})`));
      canvas.drawPath(path, fill);

      // the ridges catch the light
      ridge.setColor(
        Skia.Color(
          `rgba(255,245,235,${(0.18 + 0.3 * Math.max(0, lt)).toFixed(3)})`,
        ),
      );
      canvas.drawLine(
        P[fc[0]][0],
        P[fc[0]][1],
        P[fc[1]][0],
        P[fc[1]][1],
        ridge,
      );
      canvas.drawLine(
        P[fc[0]][0],
        P[fc[0]][1],
        P[fc[2]][0],
        P[fc[2]][1],
        ridge,
      );
    }
  }
}

function WaveLetter({
  ch,
  index,
  clock,
}: {
  ch: string;
  index: number;
  clock: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    // 1.4s loop, each letter .08s behind the one before; it hops up, orange, a bit bigger
    let p = (clock.value - (index * 0.08) / 1.4) % 1;
    if (p < 0) p += 1;
    const k = p < 0.25 ? p / 0.25 : p < 0.6 ? 1 - (p - 0.25) / 0.35 : 0;
    const e = k * k * (3 - 2 * k);
    return {
      transform: [{ translateY: -9 * e }, { scale: 1 + 0.25 * e }],
      color: e > 0.5 ? "#ff9a4d" : "#cfdcff",
    };
  });
  return <Animated.Text style={[styles.letter, style]}>{ch}</Animated.Text>;
}

/** A word that pops in on a bouncy spring, with a little wobble. */
function PopText({
  text,
  top,
  pop,
  style,
}: {
  text: string;
  top: number;
  pop: SharedValue<number>;
  style: object;
}) {
  const anim = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, pop.value * 3)),
    transform: [
      { scale: Math.max(0, pop.value) },
      { rotate: `${(1 - pop.value) * -14}deg` },
    ],
  }));
  return <Animated.Text style={[style, { top }, anim]}>{text}</Animated.Text>;
}

const BOUNCY = { damping: 14, stiffness: 130, mass: 0.9 }; // a small overshoot, then settles
const POPPY = { damping: 7, stiffness: 200, mass: 0.7 };

export default function WebtzarIntro({
  ready = false,
  onReveal,
  onDone,
  assembled = false,
}: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const { t } = useTranslation();

  const onRevealRef = useRef(onReveal);
  onRevealRef.current = onReveal;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const [opening, setOpening] = useState(false);

  // Logo layout on screen.
  const logoW = Math.min(W * 0.62, 260);
  const s = logoW / LOGO_W;
  const logoH = LOGO_H * s;
  const left = (W - logoW) / 2;
  // "powered by", the logo and "webtzar studio" are centred together on the screen
  const top =
    (H - POWERED_GAP - logoH - STUDIO_GAP - STUDIO_H) / 2 + POWERED_GAP;
  const box = (p: readonly number[]) => ({
    left: left + (p[0] - p[2] / 2 - LOGO_X0) * s,
    top: top + (p[1] - p[3] / 2 - LOGO_Y0) * s,
    width: p[2] * s,
    height: p[3] * s,
  });
  const gemW = PART_GEM[2] * s;
  const gemH = PART_GEM[3] * s;
  const gemTx = left + (PART_GEM[0] - LOGO_X0) * s;
  const gemTy = top + (PART_GEM[1] - LOGO_Y0) * s;
  const hoverX = W / 2;
  const hoverY = H / 2;
  const holeMax = Math.hypot(W, H) / 2 + 8;

  const letters = useMemo(
    () =>
      Array.from(
        String(t("loading"))
          .replace(/[.…]+$/u, "")
          .toLocaleUpperCase(),
      ),
    [t],
  );

  const spin = useSharedValue(0);
  const hop = useSharedValue(0);
  const land = useSharedValue(assembled ? 1 : 0);
  const pieceLeft = useSharedValue(assembled ? 1 : 0);
  const pieceRight = useSharedValue(assembled ? 1 : 0);
  const pieceY = useSharedValue(assembled ? 1 : 0);
  const textOpacity = useSharedValue(assembled ? 0 : 1);
  const wave = useSharedValue(0);
  const poweredPop = useSharedValue(assembled ? 1 : 0);
  const studioPop = useSharedValue(assembled ? 1 : 0);
  /** Squash (+) / stretch (-) of the whole logo: the landing "boing" and the exit wind-up. */
  const squash = useSharedValue(0);
  const groupScale = useSharedValue(1);
  const hole = useSharedValue(0);

  // Turning, and in the air hopping like a ball.
  useEffect(() => {
    const turnMs = 360 / (assembled ? SPIN_DEG_PER_MS / 3 : SPIN_DEG_PER_MS);
    spin.value = withRepeat(
      withTiming(spin.value + 360, { duration: turnMs, easing: Easing.linear }),
      -1,
      false,
    );
    if (!assembled) {
      hop.value = withRepeat(
        withTiming(1, { duration: HOP_MS, easing: Easing.linear }),
        -1,
        false,
      );
      wave.value = withRepeat(
        withTiming(1, { duration: 1400, easing: Easing.linear }),
        -1,
        false,
      );
    }
    return () => {
      cancelAnimation(spin);
      cancelAnimation(hop);
      cancelAnimation(wave);
    };
  }, [assembled, hop, spin, wave]);

  // Once loaded (and the gem has hopped a while): pieces bounce in, the gem lands
  // with a boing, the words pop up; then the logo is sucked away and a round hole
  // opens from the middle onto the screen underneath.
  const startedAt = useRef(Date.now());
  useEffect(() => {
    if (assembled || !ready) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));
    const wait = Math.max(0, MIN_SPIN_MS - (Date.now() - startedAt.current));

    later(wait, () => {
      textOpacity.value = withTiming(0, { duration: 200 });
      pieceY.value = withDelay(120, withSpring(1, BOUNCY));
      pieceLeft.value = withDelay(280, withSpring(1, BOUNCY));
      pieceRight.value = withDelay(360, withSpring(1, BOUNCY));

      // slow the turn to rest face on, at least ~300deg further
      const a0 = spin.value;
      cancelAnimation(spin);
      spin.value = a0;
      spin.value = withTiming(Math.ceil((a0 + 300) / 360) * 360, {
        duration: LAND_MS,
        easing: Easing.out(Easing.cubic),
      });
      land.value = withTiming(1, {
        duration: LAND_MS,
        easing: Easing.inOut(Easing.cubic),
      });

      // touchdown: the whole logo goes boing
      squash.value = withDelay(
        LAND_MS - 40,
        withSequence(
          withTiming(1, { duration: 80, easing: Easing.out(Easing.quad) }),
          withSpring(0, { damping: 5, stiffness: 260, mass: 0.6 }),
        ),
      );
      poweredPop.value = withDelay(LAND_MS + 80, withSpring(1, POPPY));
      studioPop.value = withDelay(LAND_MS + 220, withSpring(1, POPPY));

      // the way out: crouch, stretch up, then get sucked into the middle
      const exitAt = LAND_MS + HOLD_MS;
      later(exitAt, () => {
        onRevealRef.current?.();
        setOpening(true);
        squash.value = withSequence(
          withTiming(1, { duration: 160, easing: Easing.out(Easing.quad) }),
          withTiming(-1, { duration: 150, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 380 }),
        );
        groupScale.value = withDelay(
          300,
          withTiming(0, { duration: 380, easing: Easing.in(Easing.back(2.2)) }),
        );
        hole.value = withDelay(
          620,
          withTiming(holeMax, {
            duration: 520,
            easing: Easing.in(Easing.cubic),
          }),
        );
      });
      later(exitAt + 620 + 520 + 40, () => onDoneRef.current?.());
    });
    return () => timers.forEach(clearTimeout);
  }, [
    assembled,
    groupScale,
    hole,
    holeMax,
    land,
    pieceLeft,
    pieceRight,
    pieceY,
    poweredPop,
    ready,
    spin,
    squash,
    studioPop,
    textOpacity,
  ]);

  const gemPicture = useDerivedValue(() => {
    const m = land.value;
    // the hop: up (ease out), down (ease in), then a squash on the ground
    const p = hop.value;
    let height = 0;
    let ground = 0;
    if (p < 0.42) {
      const u = p / 0.42;
      height = 1 - (1 - u) * (1 - u);
    } else if (p < 0.84) {
      const u = (p - 0.42) / 0.42;
      height = 1 - u * u;
    } else {
      ground = Math.sin((Math.PI * (p - 0.84)) / 0.16);
    }
    const air = 1 - m; // all of that fades out as it flies to the logo
    const stretch = p < 0.84 ? 0.1 * (1 - height) : 0;
    const sx = 1 + (-stretch * 0.6 + 0.2 * ground) * air;
    const sy = 1 + (stretch - 0.2 * ground) * air;

    const k = HOVER_SCALE + (1 - HOVER_SCALE) * m;
    const w = gemW * k;
    const h = gemH * k;
    const x = hoverX + (gemTx - hoverX) * m;
    const y =
      hoverY -
      HOP_PX * height * air +
      (h * (1 - sy)) / 2 + // squash from its bottom tip, like a ball on the floor
      (gemTy - hoverY) * m -
      Math.sin(Math.PI * m) * 110; // a big cartoon arc onto the logo
    return createPicture((canvas) => {
      drawGem(canvas, x, y, w * sx, h * sy, spin.value);
    });
  });

  const leftStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -W * 1.2 * (1 - pieceLeft.value) },
      { rotate: `${-35 * (1 - pieceLeft.value)}deg` },
    ],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: W * 1.2 * (1 - pieceRight.value) },
      { rotate: `${35 * (1 - pieceRight.value)}deg` },
    ],
  }));
  const yStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: H * 1.2 * (1 - pieceY.value) },
      { scaleY: 1 + 0.25 * (1 - pieceY.value) },
    ],
  }));
  const textStyle = useAnimatedStyle(() => ({ opacity: textOpacity.value }));
  const groupStyle = useAnimatedStyle(() => ({
    transform: [
      { scaleX: groupScale.value * (1 + 0.12 * squash.value) },
      { scaleY: groupScale.value * (1 - 0.14 * squash.value) },
    ],
  }));

  const bgR = Math.hypot(W / 2, Math.max(H * 0.46, H * 0.54));

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: opening ? "transparent" : WEBTZAR_BG },
      ]}
      pointerEvents="none"
    >
      <Canvas style={StyleSheet.absoluteFill}>
        <Rect x={0} y={0} width={W} height={H}>
          <RadialGradient
            c={vec(W / 2, H * 0.46)}
            r={bgR}
            colors={["#22408f", "#142a63", WEBTZAR_BG]}
            positions={[0, 0.34, 0.72]}
          />
        </Rect>
        {/* the way out: a round hole onto the screen underneath */}
        <Circle cx={W / 2} cy={H / 2} r={hole} blendMode="clear" />
      </Canvas>

      <Animated.View style={[StyleSheet.absoluteFill, groupStyle]}>
        <Animated.View style={[styles.abs, box(PART_LEFT), leftStyle]}>
          <Image
            source={LOGO_LEFT}
            style={styles.fill}
            contentFit="fill"
            transition={0}
          />
        </Animated.View>
        <Animated.View style={[styles.abs, box(PART_RIGHT), rightStyle]}>
          <Image
            source={LOGO_RIGHT}
            style={styles.fill}
            contentFit="fill"
            transition={0}
          />
        </Animated.View>
        <Animated.View style={[styles.abs, box(PART_Y), yStyle]}>
          <Image
            source={LOGO_Y}
            style={styles.fill}
            contentFit="fill"
            transition={0}
          />
        </Animated.View>

        <Canvas style={StyleSheet.absoluteFill}>
          <Picture picture={gemPicture} />
        </Canvas>

        <PopText
          text="powered by"
          top={top - POWERED_GAP}
          pop={poweredPop}
          style={styles.powered}
        />
        <PopText
          text="webtzar studio"
          top={top + logoH + STUDIO_GAP}
          pop={studioPop}
          style={styles.studio}
        />
      </Animated.View>

      {!assembled && (
        <Animated.View
          style={[
            styles.wave,
            { top: hoverY + gemH * HOVER_SCALE * 0.62 + 22 },
            textStyle,
          ]}
        >
          {letters.map((ch, i) => (
            <WaveLetter key={`${ch}-${i}`} ch={ch} index={i} clock={wave} />
          ))}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
  },
  abs: { position: "absolute" },
  fill: { width: "100%", height: "100%" },
  powered: {
    position: "absolute",
    left: 0,
    right: 0,
    textAlign: "center",
    fontFamily: "OpenSans-Light",
    fontSize: 14,
    letterSpacing: 1,
    color: "rgba(255,255,255,0.9)",
  },
  studio: {
    position: "absolute",
    left: 0,
    right: 0,
    height: STUDIO_H,
    textAlign: "center",
    fontFamily: "OpenSans-SemiBold",
    fontSize: 18,
    lineHeight: STUDIO_H,
    letterSpacing: 2,
    color: "#ffffff",
  },
  wave: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
  },
  letter: {
    fontFamily: "OpenSans-SemiBold",
    fontSize: 12,
    letterSpacing: 6,
    color: "#cfdcff",
  },
});
