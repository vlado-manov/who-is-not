// src/screens/styles/heroPicker.styles.ts
import { StyleSheet } from "react-native";

import { scaleStyles } from "../../utils/scale";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const getArrowMetrics = (windowWidth: number) => {
  const t = clamp((windowWidth - 360) / 70, 0, 1);
  const height = Math.round(48 + t * 8);
  const width = Math.round(height * 1.0357);
  const sideOffset = Math.round(14 + t * 10);
  return { width, height, sideOffset };
};

/**
 * Phone-size styles, scaled for tablets at the end. `quoteOverlayTop` already
 * includes the (scaled) safe-area inset, so it is applied after scaling.
 */
export const createHeroPickerStyles = (
  quoteOverlayTop: number,
  windowWidth: number,
  s: number = 1,
  sz: (n: number) => number = (n) => n,
) => {
  const arrow = getArrowMetrics(windowWidth);
  const base = StyleSheet.create({
    stage: {
      position: "relative",
      width: "100%",
      flex: 1,
      minHeight: 0,
      alignItems: "center",
      justifyContent: "center",
    },
    heroImageContainer: {
      width: "100%",
      height: "100%",
    },

    heroImageWrap: {
      ...StyleSheet.absoluteFill,
      alignItems: "center",
      justifyContent: "center",
    },
    heroImage: {
      ...StyleSheet.absoluteFill,
      width: "100%",
      height: "100%",
    },
    arrowLeft: {
      position: "absolute",
      left: arrow.sideOffset,
      top: "50%",
      transform: [{ translateY: -sz(arrow.height) / 2 }],
      zIndex: 50,
    },
    arrowRight: {
      position: "absolute",
      right: arrow.sideOffset,
      top: "50%",
      transform: [{ translateY: -sz(arrow.height) / 2 }],
      zIndex: 50,
    },
    arrowIcon: {
      width: arrow.width,
      height: arrow.height,
    },
    lockOverlay: {
      alignItems: "center",
      justifyContent: "center",
      zIndex: 10,
    },
    backgroundOverlay: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "black",
      zIndex: 5,
    },
    contentLayer: {
      flex: 1,
      zIndex: 10,
    },
    quoteBubble: {
      backgroundColor: "#FFFFFF",
      borderRadius: 22,
      paddingVertical: 18,
      paddingHorizontal: 22,
      minWidth: "92%",
      maxWidth: "92%",
      alignSelf: "center",
      flexShrink: 1,
    },
    quoteBubbleShadow: {
      shadowColor: "#000",
      shadowOpacity: 0.18,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      elevation: 8,
    },
    quoteBubbleTailWrap: {
      position: "absolute",
      bottom: -14,
      left: "50%",
      transform: [{ translateX: -sz(12) }],
    },
    quoteBubbleTail: {
      width: 0,
      height: 0,
      borderLeftWidth: sz(12),
      borderRightWidth: sz(12),
      borderTopWidth: sz(14),
      borderLeftColor: "transparent",
      borderRightColor: "transparent",
      borderTopColor: "#FFFFFF",
    },
    heroFooterWrap: {
      width: "100%",
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 0,
    },
    namePlateShadow: {
      shadowColor: "#642200",
      shadowOpacity: 1,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 8 },
      elevation: 14,
    },
    quoteOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      alignItems: "center",
      zIndex: 40,
      paddingHorizontal: 16,
    },
    namePlate: {
      borderRadius: 18,
      paddingHorizontal: 32,
      paddingVertical: 8,
      alignItems: "center",
      shadowColor: "#000",
      shadowOpacity: 0.8,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 4 },
      elevation: 14,
      borderTopWidth: 1,
      borderTopColor: "rgba(251,192,32,1)",
      borderBottomWidth: 1,
      borderBottomColor: "rgba(160,110,60,0.7)",
    },
    nameDivider: {
      width: "88%",
      height: 1,
      marginVertical: 6,
      backgroundColor: "rgba(89,36,16,0.5)",
    },
    heroCtaWrap: {
      marginTop: 14,
      transform: [{ translateY: sz(6) }],
    },
    nameOverlay: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 60,
      paddingHorizontal: 20,
    },
    nameOverlayInner: {
      backgroundColor: "rgba(255,255,255,0.96)",
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingTop: 20,
      paddingBottom: 28,
      paddingHorizontal: 20,
      shadowColor: "#000",
      shadowOpacity: 0.25,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: -6 },
      elevation: 18,
    },
    namingOverlay: {
      position: "absolute",
      top: "40%",
      left: 0,
      right: 0,
      alignItems: "center",
      zIndex: 50,
    },
  });
  const scaled = scaleStyles(base, s, sz);
  return {
    ...scaled,
    quoteOverlay: { ...scaled.quoteOverlay, top: quoteOverlayTop },
  };
};