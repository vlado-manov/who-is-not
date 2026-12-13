// src/components/game/GameCoach.tsx
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import type { ViewInstance } from "react-native";
import Svg, { Path } from "react-native-svg";
import { BlurView } from "expo-blur";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import CamButton from "../cam/CamButton";
import CamText from "../cam/CamText";
import { CAM_OVERLAY_BLACK, CAM_TEXT } from "../../screens/Cam/cam.constants";
import AudioManager from "../../utils/audioManager";
import { createScaledStyles, scaleOnce } from "../../utils/scale";

export type CoachStep = {
  /** The element to light up; without one the step is centred text only. */
  target?: React.RefObject<ViewInstance | null>;
  title: string;
  body: string;
};

type Rect = { x: number; y: number; w: number; h: number };

type Props = {
  steps: CoachStep[];
  /** Label of the last step's button (default "Got it"). */
  doneLabel?: string;
  /** Finished every step. */
  onDone: () => void;
  /** "Skip" pressed (hidden when not given). */
  onSkip?: () => void;
  /**
   * Android blurs only what is inside a `BlurTargetView`: the screen wraps its
   * content in one and passes it here. iOS blurs whatever is behind anyway.
   */
  blurTarget?: React.RefObject<ViewInstance | null>;
};

const BLUR = 18;

/** Blur everywhere except the lit element: four strips around it (or one sheet). */
function BlurAround({
  hole,
  W,
  H,
  target,
}: {
  hole: Rect | null;
  W: number;
  H: number;
  target?: React.RefObject<ViewInstance | null>;
}) {
  const strips = hole
    ? (() => {
        const x = Math.max(0, hole.x - PAD);
        const y = Math.max(0, hole.y - PAD);
        const r = Math.min(W, hole.x + hole.w + PAD);
        const b = Math.min(H, hole.y + hole.h + PAD);
        return [
          { left: 0, top: 0, width: W, height: y },
          { left: 0, top: b, width: W, height: Math.max(0, H - b) },
          { left: 0, top: y, width: x, height: Math.max(0, b - y) },
          { left: r, top: y, width: Math.max(0, W - r), height: Math.max(0, b - y) },
        ];
      })()
    : [{ left: 0, top: 0, width: W, height: H }];
  return (
    <>
      {strips.map((s, i) =>
        s.width > 0 && s.height > 0 ? (
          <BlurView
            key={i}
            pointerEvents="none"
            intensity={BLUR}
            tint="dark"
            blurMethod="dimezisBlurViewSdk31Plus"
            blurTarget={target}
            style={[styles.strip, s]}
          />
        ) : null,
      )}
    </>
  );
}

const PAD = 10;
const RADIUS = 20;

function holePath(W: number, H: number, r: Rect | null) {
  const full = `M0,0 H${W} V${H} H0 Z`;
  if (!r) return full;
  const x = r.x - PAD;
  const y = r.y - PAD;
  const w = r.w + PAD * 2;
  const h = r.h + PAD * 2;
  const R = Math.min(RADIUS, w / 2, h / 2);
  return (
    `${full} M${x + R},${y} H${x + w - R} A${R},${R} 0 0 1 ${x + w},${y + R} ` +
    `V${y + h - R} A${R},${R} 0 0 1 ${x + w - R},${y + h} H${x + R} ` +
    `A${R},${R} 0 0 1 ${x},${y + h - R} V${y + R} A${R},${R} 0 0 1 ${x + R},${y} Z`
  );
}

const lerp = (a: Rect, b: Rect, t: number): Rect => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  w: a.w + (b.w - a.w) * t,
  h: a.h + (b.h - a.h) * t,
});

/**
 * Short spotlight guide in the TikTok-mode look (like `CamCoachMark`): the
 * screen dims except a rounded light on one element, and next to it a
 * left-aligned title, one line of explanation, a button and "Skip".
 * The light glides from step to step; tapping anywhere also moves on.
 */
export default function GameCoach({ steps, doneLabel, onDone, onSkip, blurTarget }: Props) {
  const { t } = useTranslation();
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const rootRef = useRef<ViewInstance>(null);
  const [step, setStep] = useState(0);
  const [hole, setHole] = useState<Rect | null>(null);
  const holeRef = useRef<Rect | null>(null);
  const move = useRef(new Animated.Value(1)).current;
  const textIn = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  /** Measured height of the text card (0 until the first layout). */
  const [cardH, setCardH] = useState(0);

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, [fade]);

  const glideTo = useCallback(
    (to: Rect | null) => {
      textIn.setValue(0);
      Animated.timing(textIn, {
        toValue: 1,
        duration: 320,
        delay: 140,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      if (!to) {
        holeRef.current = null;
        setHole(null);
        return;
      }
      const from = holeRef.current ?? to;
      move.stopAnimation();
      move.setValue(0);
      const id = move.addListener(({ value }) => {
        const r = lerp(from, to, value);
        holeRef.current = r;
        setHole(r);
      });
      Animated.timing(move, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(() => move.removeListener(id));
    },
    [move, textIn],
  );

  // Measure this step's element (relative to the overlay) and move the light there.
  useEffect(() => {
    const node = steps[step]?.target?.current;
    const root = rootRef.current;
    if (!node || !root) {
      glideTo(null);
      return;
    }
    // One frame so a screen that just laid out has its final positions.
    const id = requestAnimationFrame(() => {
      root.measureInWindow((rx, ry) => {
        node.measureInWindow((x, y, w, h) => {
          glideTo(w && h ? { x: x - rx, y: y - ry, w, h } : null);
        });
      });
    });
    return () => cancelAnimationFrame(id);
  }, [step, steps, glideTo]);

  const last = step >= steps.length - 1;
  const next = () => {
    AudioManager.playButtonClick();
    if (last) onDone();
    else setStep((s) => s + 1);
  };
  const skip = () => {
    AudioManager.playButtonClick();
    onSkip?.();
  };

  // Where the text card goes: under the light if it fits there, above it if
  // that fits, beside it on a wide (landscape iPad) screen, else centred
  // vertically on the screen over the light. Uses the card's measured height, so the bigger
  // tablet text never runs off the screen.
  const EDGE = scaleOnce(16);
  const GAP = PAD + 20;
  const estH = cardH || scaleOnce(220);
  const topLimit = insets.top + EDGE;
  const bottomLimit = H - insets.bottom - EDGE;
  const clampTop = (y: number) => Math.max(topLimit, Math.min(y, bottomLimit - estH));
  const sideW = Math.min(scaleOnce(420), W * 0.4);
  let below = true;
  let textPos: Record<string, number> = {};
  if (!hole) {
    textPos = { top: clampTop(H * 0.38) };
  } else {
    const belowTop = hole.y + hole.h + GAP;
    const aboveBottom = hole.y - GAP;
    const fitsBelow = belowTop + estH <= bottomLimit;
    const fitsAbove = aboveBottom - estH >= topLimit;
    const preferBelow = hole.y + hole.h / 2 < H * 0.5;
    const leftRoom = hole.x - GAP;
    const rightRoom = W - (hole.x + hole.w) - GAP;
    if ((preferBelow && fitsBelow) || (!fitsAbove && fitsBelow)) {
      textPos = { top: belowTop };
    } else if (fitsAbove) {
      below = false;
      textPos = { top: aboveBottom - estH };
    } else if (Math.max(leftRoom, rightRoom) >= sideW) {
      // Beside the light, vertically centred on it.
      const top = clampTop(hole.y + hole.h / 2 - estH / 2);
      textPos =
        rightRoom >= leftRoom
          ? { top, left: hole.x + hole.w + GAP, right: EDGE }
          : { top, left: EDGE, right: W - hole.x + GAP };
    } else {
      textPos = { top: clampTop(H / 2 - estH / 2) };
    }
  }

  const current = steps[step];
  if (!current) return null;

  return (
    <Animated.View ref={rootRef} style={[StyleSheet.absoluteFill, styles.root, { opacity: fade }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={next} accessibilityRole="button">
        <BlurAround hole={hole} W={W} H={H} target={blurTarget} />
        <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Path d={holePath(W, H, hole)} fill={CAM_OVERLAY_BLACK} fillRule="evenodd" />
        </Svg>
        {hole ? (
          <View
            pointerEvents="none"
            style={[
              styles.ring,
              { left: hole.x - PAD, top: hole.y - PAD, width: hole.w + PAD * 2, height: hole.h + PAD * 2 },
            ]}
          />
        ) : null}
      </Pressable>

      <Animated.View
        pointerEvents="box-none"
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (Math.abs(h - cardH) > 1) setCardH(h);
        }}
        style={[
          styles.card,
          textPos,
          {
            opacity: textIn,
            transform: [{ translateY: textIn.interpolate({ inputRange: [0, 1], outputRange: [below ? -8 : 8, 0] }) }],
          },
        ]}
      >
        {steps.length > 1 ? (
          <CamText variant="subtitle" style={styles.counter}>
            {`${step + 1}/${steps.length}`}
          </CamText>
        ) : null}
        <CamText variant="title" shadow>
          {current.title}
        </CamText>
        <CamText variant="subtitle" shadow style={styles.body}>
          {current.body}
        </CamText>
        <View style={styles.actions}>
          <CamButton
            title={last ? doneLabel ?? t("got_it") : t("next")}
            size="md"
            onPress={next}
          />
          {onSkip ? (
            <Pressable hitSlop={12} onPress={skip} accessibilityRole="button">
              <CamText variant="body" style={styles.skip}>
                {t("skip")}
              </CamText>
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = createScaledStyles({
  root: { zIndex: 999, elevation: 999 },
  strip: { position: "absolute", overflow: "hidden" },
  ring: {
    position: "absolute",
    borderRadius: RADIUS,
    borderWidth: 2,
    borderColor: CAM_TEXT,
  },
  card: { position: "absolute", left: 24, right: 24, gap: 8 },
  counter: { fontSize: 13, lineHeight: 16, letterSpacing: 1 },
  body: { opacity: 0.85 },
  // Button first, "Skip" right under it (never beside it, over the lit area).
  actions: { alignItems: "flex-start", gap: 12, marginTop: 8 },
  skip: { opacity: 0.75, paddingVertical: 4 },
});
