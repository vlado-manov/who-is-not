// src/constants/legal.ts
import { Linking } from "react-native";

/** Public legal pages (served by the website). */
export const LEGAL_BASE_URL = "https://whoisnot.app";

export type LegalKind = "privacy" | "terms";

const LEGAL_LANGS = ["en", "bg", "fr", "es"] as const;

/** `https://whoisnot.app/<privacy|terms>?lang=<en|bg|fr|es>`; unknown languages get English. */
export function legalUrl(kind: LegalKind, language?: string | null): string {
  const base = (language ?? "en").toLowerCase().split(/[-_]/)[0];
  const lang = (LEGAL_LANGS as readonly string[]).includes(base) ? base : "en";
  return `${LEGAL_BASE_URL}/${kind}?lang=${lang}`;
}

/** Opens a legal page in the system browser (expo-web-browser is not installed). */
export function openLegalPage(kind: LegalKind, language?: string | null): void {
  Linking.openURL(legalUrl(kind, language)).catch(() => {
    // No browser available: nothing more we can do from here.
  });
}
