import React, { useRef } from "react";
import {
  Pressable,
  Text,
  View,
  Animated,
  Platform,
  ImageSourcePropType,
  GestureResponderEvent,
} from "react-native";
import AppImage from "../AppImage";
import { LinearGradient } from "expo-linear-gradient";
import AudioManager from "../../utils/audioManager";
import { useUiStyle } from "../../context/UiStyleContext";
import {
  TABLET_BUTTON_FONT_BOOST,
  TABLET_BUTTON_HEIGHT_BOOST,
  tabletButtonWidthStyle,
  useScale,
} from "../../utils/scale";
import { TIKTOK_ACCENT, TIKTOK_ON_ACCENT } from "../../constants/tiktokTheme";

/* -------------------------------------------------------------------------- */
/* TYPES */
/* -------------------------------------------------------------------------- */

export type ButtonVariant = "default" | "pill" | "circle";
export type ButtonAppearance =
  | "primary"
  | "secondary"
  | "tertiary"
  | "danger"
  | "custom";

export type ButtonFontSize = "xs" | "sm" | "md" | "lg" | "xl";
export type ButtonSize = "xs" | "sm" | "md" | "lg";

interface CustomButtonProps {
  title: string;
  onPress?: (e: GestureResponderEvent) => void;
  /**
   * Fires on touch-down, before `onPress`. For buttons where the moment of the
   * touch matters (the DeathMatch stopwatch); the click sound then plays on
   * touch-down as well.
   */
  onPressIn?: (e: GestureResponderEvent) => void;

  variant?: ButtonVariant;
  appearance?: ButtonAppearance;

  fullWidth?: boolean;
  disabled?: boolean;

  /** visuals */
  gradientColors?: string[];
  gradientStart?: { x: number; y: number };
  gradientEnd?: { x: number; y: number };
  backgroundImage?: ImageSourcePropType;
  /** Semi-transparent gradient overlay rendered on top of backgroundImage (for tinting/vignette). */
  overlayColors?: string[];
  overlayStart?: { x: number; y: number };
  overlayEnd?: { x: number; y: number };
  solidColor?: string;
  showGloss?: boolean;
  glossOpacity?: number;

  /** icon */
  icon?: ImageSourcePropType;
  iconSize?: number;
  /** Defaults to `iconSize` for both dimensions when omitted. */
  iconWidth?: number;
  iconHeight?: number;
  /** Vector / custom icon (e.g. @expo/vector-icons). Shown before `icon` image if both set. */
  iconNode?: React.ReactNode;
  iconPosition?: "inline" | "leftAbsolute";
  /**
   * Renders the icon *outside* the clipped button body (sibling of overflow:hidden layer).
   * `play` / `party`: top -8, left -10 · `store`: left -16, bottom -8 · `rulebook`: right side, vertically centered.
   */
  iconOverlayPreset?: "play" | "store" | "rulebook" | "party";
  /** e.g. `-10deg` — used with overlay presets. */
  iconRotation?: string;
  /**
   * Absolute offsets for the overlay icon (px; may be negative). Omitted keys fall back to
   * `iconOverlayPreset` / `leftAbsolute` defaults; only set keys are applied to layout.
   */
  iconTop?: number;
  iconBottom?: number;
  iconLeft?: number;
  iconRight?: number;
  /**
   * When `true` (default), extra horizontal padding keeps the label away from the overlay icon.
   * Set `false` to keep the title centered/symmetric — icon is decorative only (`pointerEvents: none`).
   */
  iconOverlayPadText?: boolean;

  /** sizing */
  btnSize?: ButtonSize;
  height?: number;
  diameter?: number;

  /** text */
  fontSize?: ButtonFontSize;
  fontSizePx?: number;
  /** Overrides default min scale when `adjustsFontSizeToFit` shrinks the title. */
  titleMinFontScale?: number;
  /** Overrides the default white title color. */
  titleColor?: string;
  /** Overrides the default SeymourOne-Regular font family for the title. */
  titleFontFamily?: string;
  /** When set, renders a polka-dot circle pattern overlay with this color. */
  circlePatternColor?: string;

  /** badge */
  label?: string;
  /** Pill position when `label` is set. Default `right` (top-right corner). */
  labelSide?: "left" | "right";
  horizontalPadding?: number;
  /** border overlay rendered inside the clip area */
  borderColor?: string;
  borderWidth?: number;
  /** glow */
  glow?: boolean;
  glowColor?: string;
  glowIntensity?: number;
  shadowColor?: string;
  /** classes */
  buttonClassName?: string;
  /** Falls back to `title` when set */
  accessibilityLabel?: string;
}

/* -------------------------------------------------------------------------- */
/* PRESETS */
/* -------------------------------------------------------------------------- */

type PresetAppearance = Exclude<ButtonAppearance, "custom">;

const APPEARANCE_PRESETS: Record<PresetAppearance, [string, string]> = {
  primary: ["#ff711c", "#FA3A00"],
  secondary: ["#cc4eed", "#e878be"],
  tertiary: ["#82b52f", "#beca2c"],
  danger: ["#FF4D4D", "#D91E18"],
};

const FONT_SIZE_MAP: Record<ButtonFontSize, number> = {
  xs: 14,
  sm: 18,
  md: 24,
  lg: 30,
  xl: 36,
};

const BTN_SIZE_HEIGHT: Record<ButtonSize, number> = {
  xs: 56,
  sm: 64,
  md: 80,
  lg: 96,
};

/* TikTok look (see `UiStyleContext`): flat, 8pt radius, sentence-case label. */
const TIKTOK_BTN_COLORS: Record<ButtonAppearance, string> = {
  primary: TIKTOK_ACCENT,
  secondary: "rgba(120,120,128,0.45)",
  tertiary: "#FFFFFF",
  danger: TIKTOK_ACCENT,
  custom: TIKTOK_ACCENT,
};

/** On white: grey secondary with dark text, black tertiary. */
const TIKTOK_LIGHT_BTN_COLORS: Record<ButtonAppearance, string> = {
  primary: TIKTOK_ACCENT,
  secondary: "#F1F1F2",
  tertiary: "#161823",
  danger: TIKTOK_ACCENT,
  custom: TIKTOK_ACCENT,
};

const TIKTOK_BTN_HEIGHT: Record<ButtonSize, number> = {
  xs: 40,
  sm: 44,
  md: 48,
  lg: 52,
};

const TIKTOK_BTN_MAX_FONT = 17;

function getPresetOverlayOffsets(
  preset: CustomButtonProps["iconOverlayPreset"],
  iconPosition: "inline" | "leftAbsolute",
  resolvedHeight: number,
  ih: number,
  sz: (n: number) => number,
): Partial<Record<"top" | "bottom" | "left" | "right", number>> {
  if (preset === "store") return { left: -sz(16), bottom: -sz(8) };
  if (preset === "rulebook")
    return { right: -sz(10), top: (resolvedHeight - ih) / 2 };
  if (preset === "play" || preset === "party")
    return { left: -sz(10), top: -sz(8) };
  if (iconPosition === "leftAbsolute") return { left: -sz(10), top: -sz(8) };
  return {};
}

function mergeIconOverlayOffsets(
  presetOffsets: Partial<Record<"top" | "bottom" | "left" | "right", number>>,
  iconTop: number | undefined,
  iconBottom: number | undefined,
  iconLeft: number | undefined,
  iconRight: number | undefined,
): Record<string, number> {
  const top = iconTop !== undefined ? iconTop : presetOffsets.top;
  const bottom = iconBottom !== undefined ? iconBottom : presetOffsets.bottom;
  const left = iconLeft !== undefined ? iconLeft : presetOffsets.left;
  const right = iconRight !== undefined ? iconRight : presetOffsets.right;
  const out: Record<string, number> = {};
  if (top !== undefined) out.top = top;
  if (bottom !== undefined) out.bottom = bottom;
  if (left !== undefined) out.left = left;
  if (right !== undefined) out.right = right;
  return out;
}

/* -------------------------------------------------------------------------- */
/* COMPONENT */
/* -------------------------------------------------------------------------- */

export default function CustomButton({
  title,
  onPress,
  onPressIn: onPressInProp,

  variant = "default",
  appearance = "primary",

  fullWidth = false,
  disabled = false,

  gradientColors,
  gradientStart,
  gradientEnd,
  backgroundImage,
  overlayColors,
  overlayStart,
  overlayEnd,
  solidColor,
  showGloss = true,
  glossOpacity = 0.25,

  icon,
  iconSize = 36,
  iconWidth,
  iconHeight,
  iconNode,
  iconPosition = "inline",
  iconOverlayPreset,
  iconRotation = "-8deg",
  iconTop,
  iconBottom,
  iconLeft,
  iconRight,
  iconOverlayPadText = true,

  btnSize = "md",
  height,
  diameter = 180,

  fontSize = "md",
  fontSizePx,
  titleMinFontScale,
  titleColor,
  titleFontFamily,
  circlePatternColor,

  borderColor,
  borderWidth: borderWidthProp,
  label,
  labelSide = "right",
  horizontalPadding = 8,
  glow = false,
  glowColor = "rgba(253, 193, 194, 0.8)",
  glowIntensity = 8,
  shadowColor = "#000",
  buttonClassName,
  accessibilityLabel: accessibilityLabelProp,
}: CustomButtonProps) {
  const uiStyle = useUiStyle();
  const { s, sz } = useScale();
  const tablet = s > 1;
  const fontBoost = tablet ? TABLET_BUTTON_FONT_BOOST : 1;
  // A bar (not a circle) never stretches across a wide tablet column.
  const widthCap =
    variant === "circle" ? null : tabletButtonWidthStyle(s, sz, undefined, fullWidth);
  const accessibilityLabel =
    accessibilityLabelProp ?? (title ? title : undefined);
  const pressAnim = useRef(new Animated.Value(0)).current;

  /* ----------------------------- Animations ------------------------------ */

  const handlePressIn = (e: GestureResponderEvent) => {
    // The caller first: it may be timing the touch.
    if (onPressInProp) {
      onPressInProp(e);
      AudioManager.playButtonClick();
    }
    Animated.timing(pressAnim, {
      toValue: 1,
      duration: 80,
      useNativeDriver: true,
    }).start();
  };

  const onPressOut = () =>
    Animated.timing(pressAnim, {
      toValue: 0,
      duration: 120,
      useNativeDriver: true,
    }).start();

  const translateY = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, sz(6)],
  });

  const scale = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.97],
  });

  const overlayOpacity = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.15],
  });

  /* ------------------------------ Styling -------------------------------- */

  const resolvedHeight =
    variant === "circle" ? sz(diameter) : sz(height ?? BTN_SIZE_HEIGHT[btnSize]);

  const radius =
    variant === "circle" ? sz(diameter) / 2 : variant === "pill" ? 999 : sz(20);

  const colors: string[] =
    (gradientColors && gradientColors.length >= 2 ? gradientColors : null) ??
    (appearance !== "custom"
      ? APPEARANCE_PRESETS[appearance]
      : APPEARANCE_PRESETS.primary);

  const resolvedFontSize = sz(fontSizePx ?? FONT_SIZE_MAP[fontSize]) * fontBoost;

  const iw = sz(iconWidth ?? iconSize);
  const ih = sz(iconHeight ?? iconSize);

  const hasCustomOverlayOffsets =
    iconTop !== undefined ||
    iconBottom !== undefined ||
    iconLeft !== undefined ||
    iconRight !== undefined;

  const presetOffsets = getPresetOverlayOffsets(
    iconOverlayPreset,
    iconPosition,
    resolvedHeight,
    ih,
    sz,
  );
  const iconOverlayOffsets = mergeIconOverlayOffsets(
    presetOffsets,
    iconTop === undefined ? undefined : sz(iconTop),
    iconBottom === undefined ? undefined : sz(iconBottom),
    iconLeft === undefined ? undefined : sz(iconLeft),
    iconRight === undefined ? undefined : sz(iconRight),
  );

  const iconOutsideOverlay = Boolean(
    icon &&
    (iconOverlayPreset ||
      iconPosition === "leftAbsolute" ||
      hasCustomOverlayOffsets),
  );

  /** Long titles: tighter horizontal padding (8px) so text can stay larger before scaling down. */
  const compactPad = title.length > 22 || (fullWidth && title.length > 16);
  const basePad = sz(compactPad ? 8 : horizontalPadding);
  const padForLeftIcon = Math.max(basePad, Math.round(iw * 0.55) + sz(8));
  const padForRightIcon = Math.max(basePad, Math.round(iw * 0.4) + sz(8));

  let contentPaddingLeft = basePad;
  let contentPaddingRight = basePad;
  if (iconOutsideOverlay && icon && iconOverlayPadText) {
    if (iconOverlayPreset === "rulebook" || iconRight !== undefined) {
      contentPaddingRight = padForRightIcon;
    }
    if (
      iconOverlayPreset === "play" ||
      iconOverlayPreset === "party" ||
      iconOverlayPreset === "store" ||
      iconPosition === "leftAbsolute" ||
      iconLeft !== undefined ||
      iconTop !== undefined ||
      iconBottom !== undefined
    ) {
      if (iconOverlayPreset !== "rulebook" && iconRight === undefined) {
        contentPaddingLeft = padForLeftIcon;
      }
    }
  }

  const shadow =
    Platform.OS === "ios"
      ? {
          shadowColor: shadowColor,
          shadowOffset: { width: 0, height: sz(5) },
          shadowOpacity: 0.8,
          shadowRadius: 0.5,
        }
      : { elevation: 10 };

  const glowShadow =
    glow && Platform.OS === "ios"
      ? {
          shadowColor: glowColor,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 1,
          shadowRadius: sz(glowIntensity),
        }
      : {};

  /* ------------------------------------------------------------------------ */

  if (uiStyle !== "game") {
    const lightUi = uiStyle === "tiktokLight";
    const tiktokDiameter = sz(diameter);
    const tiktokHeight =
      variant === "circle"
        ? tiktokDiameter
        : sz(height ?? TIKTOK_BTN_HEIGHT[btnSize]) *
          (tablet && height === undefined ? TABLET_BUTTON_HEIGHT_BOOST : 1);
    const tiktokColors = lightUi ? TIKTOK_LIGHT_BTN_COLORS : TIKTOK_BTN_COLORS;
    const darkLabel = lightUi
      ? appearance === "secondary"
      : appearance === "tertiary";
    // Accent-coloured buttons (primary / danger / custom) take the accent's text
    // colour — not when the button has its own colour (e.g. Apple's black).
    const onAccent =
      !solidColor &&
      (appearance === "primary" || appearance === "danger" || appearance === "custom");
    const tiktokLabelColor =
      titleColor ?? (darkLabel ? "#161823" : onAccent ? TIKTOK_ON_ACCENT : "#fff");
    return (
      <View
        // Tilts belong to the game look.
        className={buttonClassName?.replace(/-?rotate-\S+/g, "").trim()}
        style={[fullWidth && { width: "100%" }, widthCap]}
      >
        <Pressable
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          onPress={(e) => {
            if (!onPressInProp) AudioManager.playButtonClick();
            onPress?.(e);
          }}
          onPressIn={handlePressIn}
          onPressOut={onPressOut}
        >
          <Animated.View
            style={{
              transform: [{ scale }],
              height: tiktokHeight,
              width: variant === "circle" ? tiktokDiameter : "100%",
              borderRadius: variant === "circle" ? tiktokDiameter / 2 : sz(8),
              backgroundColor: solidColor ?? tiktokColors[appearance],
              borderWidth: borderWidthProp ?? 0,
              borderColor: borderColor ?? "transparent",
              opacity: disabled ? 0.5 : 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: sz(8),
              paddingHorizontal: variant === "circle" ? 0 : sz(16),
              overflow: "hidden",
            }}
          >
            {iconNode}
            {icon && (
              <AppImage
                source={icon}
                contentFit="contain"
                style={{
                  width: Math.min(iw, tiktokHeight * 0.6),
                  height: Math.min(ih, tiktokHeight * 0.6),
                }}
              />
            )}
            {title ? (
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                style={{
                  flexShrink: 1,
                  color: tiktokLabelColor,
                  fontSize: Math.min(resolvedFontSize, sz(TIKTOK_BTN_MAX_FONT) * fontBoost),
                  fontFamily: "TikTokSans-Bold",
                }}
              >
                {title}
              </Text>
            ) : null}
            <Animated.View
              pointerEvents="none"
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: "#000",
                opacity: overlayOpacity,
              }}
            />
          </Animated.View>
        </Pressable>
        {label && (
          <View
            style={{
              position: "absolute",
              top: -sz(8),
              ...(labelSide === "left" ? { left: sz(8) } : { right: sz(8) }),
              backgroundColor: "#fff",
              paddingHorizontal: sz(6),
              paddingVertical: sz(2),
              borderRadius: sz(4),
              maxWidth: sz(148),
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                color: "#161823",
                fontSize: sz(10),
                fontFamily: "TikTokSans-Bold",
              }}
            >
              {label}
            </Text>
          </View>
        )}
      </View>
    );
  }

  return (
    <View
      className={buttonClassName}
      style={[
        glowShadow,
        fullWidth && { width: "100%" },
        widthCap,
        iconOutsideOverlay && { overflow: "visible" as const },
      ]}
    >
      {glow && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            inset: -2,
            borderRadius: radius + 2,
            backgroundColor: glowColor,
            opacity: 0.45,
            zIndex: -1,
          }}
        />
      )}

      <View
        style={[
          shadow,
          { borderRadius: radius, width: "100%" },
          iconOutsideOverlay && { overflow: "visible" as const },
        ]}
      >
        <Pressable
          style={{ width: "100%" }}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          onPress={(e) => {
            if (!onPressInProp) AudioManager.playButtonClick();
            onPress?.(e);
          }}
          onPressIn={handlePressIn}
          onPressOut={onPressOut}
        >
          <View style={{ position: "relative", width: "100%" }}>
            <Animated.View
              style={{
                transform: [{ translateY }, { scale }],
                borderRadius: radius,
                overflow: "hidden",
                height: resolvedHeight,
                width: variant === "circle" ? sz(diameter) : "100%",
                opacity: disabled ? 0.5 : 1,
              }}
            >
              {/* BACKGROUND */}
              {backgroundImage ? (
                <AppImage
                  source={backgroundImage}
                  contentFit="cover"
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                  }}
                />
              ) : solidColor ? (
                <View
                  style={{
                    position: "absolute",
                    inset: 0,
                    backgroundColor: solidColor,
                  }}
                />
              ) : (
                <LinearGradient
                  colors={colors as any}
                  start={gradientStart ?? { x: 0, y: 0 }}
                  end={gradientEnd ?? { x: 1, y: 1 }}
                  style={{ position: "absolute", inset: 0 }}
                />
              )}
              {/* COLOR OVERLAY — on top of backgroundImage for tinting */}
              {backgroundImage && overlayColors && overlayColors.length >= 2 && (
                <LinearGradient
                  colors={overlayColors as any}
                  start={overlayStart ?? { x: 0, y: 0 }}
                  end={overlayEnd ?? { x: 1, y: 1 }}
                  style={{ position: "absolute", inset: 0 }}
                />
              )}

              {/* GLOSS */}
              {showGloss && (
                <View
                  style={{
                    position: "absolute",
                    top: sz(4),
                    left: sz(4),
                    right: sz(4),
                    height: "45%",
                    borderRadius: radius,
                    backgroundColor: `rgba(255,255,255,${glossOpacity})`,
                  }}
                />
              )}

              {/* CIRCLE PATTERN OVERLAY */}
              {circlePatternColor && (
                <View
                  pointerEvents="none"
                  style={{ position: "absolute", inset: 0, overflow: "hidden" }}
                >
                  {Array.from({ length: 60 }).map((_, i) => {
                    const col = i % 12;
                    const row = Math.floor(i / 12);
                    return (
                      <View
                        key={i}
                        style={{
                          position: "absolute",
                          width: sz(16),
                          height: sz(16),
                          borderRadius: sz(8),
                          backgroundColor: circlePatternColor,
                          left: sz(col * 24 - 4),
                          top: sz(row * 24 - 4),
                        }}
                      />
                    );
                  })}
                </View>
              )}

              {/* BORDER OVERLAY — inside clip so it follows borderRadius */}
              {borderWidthProp != null && borderColor && (
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: radius,
                    borderWidth: borderWidthProp,
                    borderColor,
                  }}
                />
              )}

              {/* CONTENT */}
              <View
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: sz(iconNode ? 8 : 14),
                  paddingLeft: contentPaddingLeft,
                  paddingRight: contentPaddingRight,
                  minWidth: 0,
                }}
              >
                {iconNode}
                {icon && !iconOutsideOverlay && (
                  <AppImage
                    source={icon}
                    contentFit="contain"
                    style={{
                      width: iw,
                      height: ih,
                    }}
                  />
                )}

                {title ? (
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={
                      titleMinFontScale ?? (compactPad ? 0.62 : 0.5)
                    }
                    style={{
                      flexShrink: 1,
                      color: titleColor ?? "#fff",
                      fontSize: resolvedFontSize,
                      textTransform: "uppercase",
                      fontFamily: titleFontFamily ?? "Tektur-Black",
                      textShadowColor: "rgba(0,0,0,0.35)",
                      textShadowOffset: { width: 0, height: sz(3) },
                      textShadowRadius: sz(4),
                    }}
                  >
                    {title}
                  </Text>
                ) : null}
              </View>

              {/* PRESS OVERLAY */}
              <Animated.View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  inset: 0,
                  backgroundColor: "#000",
                  opacity: overlayOpacity,
                }}
              />
            </Animated.View>

            {iconOutsideOverlay && icon ? (
              <View
                pointerEvents="none"
                style={[
                  {
                    position: "absolute",
                    width: iw,
                    height: ih,
                    zIndex: 4,
                    transform: [{ rotate: iconRotation }],
                  },
                  iconOverlayOffsets,
                ]}
              >
                <AppImage
                  source={icon}
                  contentFit="contain"
                  style={{ width: iw, height: ih }}
                />
              </View>
            ) : null}
          </View>
        </Pressable>

        {/* BADGE */}
        {label && (
          <View
            style={{
              position: "absolute",
              top: -sz(10),
              ...(labelSide === "left" ? { left: -sz(10) } : { right: -sz(10) }),
              backgroundColor: "#FFD966",
              paddingHorizontal: sz(8),
              paddingVertical: sz(4),
              borderRadius: 999,
              maxWidth: sz(148),
            }}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.55}
              style={{
                color: "#000",
                fontSize: sz(10),
                fontWeight: "800",
                textTransform: "uppercase",
              }}
            >
              {label}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}
