// src/constants/tiktokTheme.ts

/** The original TikTok pink, kept to go back to. */
export const TIKTOK_PINK = "#FE2C55";
/** Our orange: the accent of the TikTok look everywhere (buttons, hide key,
 * caret, VS badge…). To go back to the pink, set these four to the pink values
 * (`TIKTOK_PINK`, pressed `#D9244A`, rgb `254,44,85`, text on it `#FFFFFF`).
 * Earlier trials: red-orange `#FE5D2C`, golden yellow `#FFC41B` (dark text). */
export const TIKTOK_ACCENT = "#F19320";
export const TIKTOK_ACCENT_PRESSED = "#D97F10";
const TIKTOK_ACCENT_RGB = "241,147,32";
/** Text and icons on an accent-coloured button. */
export const TIKTOK_ON_ACCENT = "#FFFFFF";

/** The accent with transparency, e.g. for soft fills and glows. */
export function tiktokAccentAlpha(alpha: number): string {
  return `rgba(${TIKTOK_ACCENT_RGB},${alpha})`;
}

/**
 * Colours and radii of the TikTok look outside Cam Mode (Store, Profile cards,
 * Help & Support): dark surfaces, white text, grey secondary text, one accent.
 */
export const TT = {
  bg: "#121212",
  /** Cards over an image or animated background. */
  surface: "rgba(22,24,35,0.92)",
  /** Fields, chips and tiles inside a card. */
  surface2: "rgba(255,255,255,0.10)",
  text: "#FFFFFF",
  text2: "rgba(255,255,255,0.6)",
  line: "rgba(255,255,255,0.12)",
  /** Chips on the flat dark background: one step lighter, with an edge. */
  chip: "#242424",
  chipBorder: "rgba(255,255,255,0.22)",
  primary: TIKTOK_ACCENT,
  primarySoft: tiktokAccentAlpha(0.16),
  /** Text on a white (selected) control. */
  onLight: "#161823",
  radius: 8,
  cardRadius: 12,
  /** Vertical space between stacked cards / sections. */
  sectionGap: 10,
} as const;

/** Light variant of the same look (online host / join): white, grey fills, dark text. */
export const TTL = {
  bg: "#FFFFFF",
  card: "#FFFFFF",
  /** Fields, chips and unselected options. */
  fill: "#F1F1F2",
  text: "#161823",
  text2: "rgba(22,24,35,0.6)",
  line: "rgba(22,24,35,0.12)",
  primary: TIKTOK_ACCENT,
  primarySoft: tiktokAccentAlpha(0.1),
  radius: 8,
  cardRadius: 12,
} as const;
