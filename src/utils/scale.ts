import {
  createContext,
  createElement,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
} from "react";
import { Dimensions, StyleSheet, useWindowDimensions } from "react-native";
import type { ImageStyle, TextStyle, ViewStyle } from "react-native";

const PHONE_SHORT_SIDE_MAX = 700;
const TABLET_CURVE_SPAN = 1032 - PHONE_SHORT_SIDE_MAX;
const MAX_SCALE = 1.65;
const REF_LONG_SIDE = 844;
const SNAP = 0.05;

/**
 * Global UI scale. Exactly 1 on every phone (short side < 700); grows with the
 * short side on tablets (iPad mini 1.10, 11" 1.25, 12.9" 1.60, 13" 1.65), capped so the long side still fits the 844pt design.
 */
export function getScale(w: number, h: number): number {
  const short = Math.min(w, h);
  const long = Math.max(w, h);
  if (short < PHONE_SHORT_SIDE_MAX) return 1;
  const curve =
    1 + 0.65 * Math.min(1, (short - PHONE_SHORT_SIDE_MAX) / TABLET_CURVE_SPAN);
  const heightCap = long / REF_LONG_SIDE;
  const s = Math.max(1, Math.min(MAX_SCALE, curve, heightCap));
  return Math.round(s / SNAP) * SNAP;
}

/** Non-reactive scale for module-level constants (pixel sizes only). */
export function getScaleOnce(): number {
  const { width, height } = Dimensions.get("window");
  return getScale(width, height);
}

export interface ScaleValue {
  s: number;
  /** Scale a layout size, rounded to 0.5. */
  sz: (n: number) => number;
  /** Scale a font size, rounded to 0.5. */
  font: (n: number) => number;
  isTabletLike: boolean;
}

function buildScale(s: number): ScaleValue {
  const sz = (n: number) => (s === 1 ? n : Math.round(n * s * 2) / 2);
  return { s, sz, font: sz, isTabletLike: s > 1 };
}

const ScaleContext = createContext<ScaleValue | null>(null);

export function ScaleProvider({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const value = useMemo(
    () => buildScale(getScale(width, height)),
    [width, height],
  );
  useEffect(() => {
    if (__DEV__) console.log(`[scale] ${width}x${height} -> s=${value.s}`);
  }, [width, height, value.s]);
  return createElement(ScaleContext.Provider, { value }, children);
}

/** Works without a provider too (falls back to the live window size). */
export function useScale(): ScaleValue {
  const ctx = useContext(ScaleContext);
  const { width, height } = useWindowDimensions();
  const fallback = useMemo(
    () => (ctx ? null : buildScale(getScale(width, height))),
    [ctx, width, height],
  );
  return ctx ?? (fallback as ScaleValue);
}

/** Tablet-only extra factor for headings and body text, on top of s. */
export const TABLET_TEXT_BOOST = 1.1;

/** Tablet-only button tuning (s > 1): bigger labels and heights, narrower bars. */
export const TABLET_BUTTON_FONT_BOOST = 1.15;
/** Phone-size px; scaled with sz. Buttons never stretch wider than this on a tablet. */
export const TABLET_BUTTON_MAX_WIDTH = 420;
/** Taller TikTok-style / Cam bars on tablets (multiplies the phone height before sz). */
export const TABLET_BUTTON_HEIGHT_BOOST = 1.3;

/**
 * Width cap for a button bar on a tablet. Returns null on phones. A caller that
 * already sets its own width / flex (a button inside a row) only gets the cap,
 * not the centring, so rows keep their layout.
 */
export function tabletButtonWidthStyle(
  s: number,
  sz: (n: number) => number,
  userStyle?: unknown,
  fillWidth = true,
): ViewStyle | null {
  if (s <= 1) return null;
  const flat = (StyleSheet.flatten(userStyle as never) ?? {}) as ViewStyle;
  const hasOwnWidth =
    flat.width !== undefined ||
    flat.flex !== undefined ||
    flat.flexGrow !== undefined ||
    flat.flexBasis !== undefined;
  if (hasOwnWidth || !fillWidth) return { maxWidth: sz(TABLET_BUTTON_MAX_WIDTH) };
  return {
    width: "100%",
    maxWidth: sz(TABLET_BUTTON_MAX_WIDTH),
    alignSelf: "center",
  };
}

type AnyStyle = ViewStyle & TextStyle & ImageStyle;

const SCALED_KEYS = new Set<string>([
  "width", "height", "minWidth", "minHeight", "maxWidth", "maxHeight",
  "top", "left", "right", "bottom", "start", "end",
  "margin", "marginTop", "marginBottom", "marginLeft", "marginRight",
  "marginHorizontal", "marginVertical", "marginStart", "marginEnd",
  "padding", "paddingTop", "paddingBottom", "paddingLeft", "paddingRight",
  "paddingHorizontal", "paddingVertical", "paddingStart", "paddingEnd",
  "gap", "rowGap", "columnGap",
  "borderRadius", "borderTopLeftRadius", "borderTopRightRadius",
  "borderBottomLeftRadius", "borderBottomRightRadius",
  "fontSize", "lineHeight", "letterSpacing",
  "shadowRadius", "textShadowRadius",
]);

const SCALED_OFFSET_KEYS = new Set<string>(["shadowOffset", "textShadowOffset"]);

function scaleStyle(style: AnyStyle, sz: (n: number) => number): AnyStyle {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(style)) {
    if (typeof value === "number" && SCALED_KEYS.has(key)) {
      out[key] = sz(value);
    } else if (
      SCALED_OFFSET_KEYS.has(key) &&
      value &&
      typeof value === "object"
    ) {
      const o = value as { width: number; height: number };
      out[key] = { width: sz(o.width), height: sz(o.height) };
    } else {
      out[key] = value;
    }
  }
  return out as AnyStyle;
}

/**
 * Scales the pixel metrics of a StyleSheet-shaped object (sizes, spacing,
 * radii, font sizes). Returns the input unchanged at scale 1, so phones keep
 * the exact original styles. Percent strings, flex, opacity, borderWidth and
 * transforms are left alone.
 */
export function scaleStyles<T extends Record<string, AnyStyle>>(
  styles: T,
  s: number,
  sz: (n: number) => number,
): T {
  if (s === 1) return styles;
  const out: Record<string, AnyStyle> = {};
  for (const [name, style] of Object.entries(styles)) {
    out[name] = scaleStyle(style, sz);
  }
  return out as T;
}

/** `const styles = useScaledStyles(baseStyles)` for module-level StyleSheets. */
export function useScaledStyles<T extends Record<string, AnyStyle>>(
  base: T,
): T {
  const { s, sz } = useScale();
  return useMemo(() => scaleStyles(base, s, sz), [base, s, sz]);
}

/**
 * Module-level `StyleSheet.create` that is scaled once, with the window size at
 * load. Safe because the app is portrait-locked and full-screen on iPad (no
 * split view), so the window never changes size while the app runs. Do not use
 * it for values derived from the window (`width * 0.8`): scale only phone-capped
 * literals there.
 */
export function createScaledStyles<T extends Record<string, AnyStyle>>(
  styles: T,
): T {
  const s = getScaleOnce();
  const sz = (n: number) => (s === 1 ? n : Math.round(n * s * 2) / 2);
  return StyleSheet.create(scaleStyles(styles, s, sz)) as T;
}

/** One pixel size scaled with the window size at load (module-level constants). */
export function scaleOnce(n: number): number {
  const s = getScaleOnce();
  return s === 1 ? n : Math.round(n * s * 2) / 2;
}
