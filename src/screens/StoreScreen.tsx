import { createScaledStyles, scaleOnce } from "../utils/scale";
import React, { useMemo, useRef, useEffect } from "react";
import {
  View,
  Image,
  ScrollView,
  StyleSheet,
  Animated,
  Easing,
  Pressable,
  Text,
  useWindowDimensions,
} from "react-native";
import { TIKTOK_ACCENT } from "../constants/tiktokTheme";
import { LinearGradient } from "expo-linear-gradient";
import FullBleedStack from "../components/FullBleedStack";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import AppImage from "../components/AppImage";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { navigateBackSafe } from "../navigation/navigateBackSafe";
import { StackNavigationProp } from "@react-navigation/stack";
import { useQuery } from "@tanstack/react-query";

import CustomText from "../components/common/CustomText";
import PremiumComponent from "../components/store/PremiumComponent";
import HeroSliderComponent from "../components/store/HeroSliderComponent";
import LoadingComponent from "../components/store/LoadingComponent";
import SuccessComponent from "../components/store/SuccessComponent";
import BundleSuccessComponent from "../components/store/BundleSuccessComponent";
import DonationThanksComponent from "../components/store/DonationThanksComponent";
import PremiumSuccessComponent from "../components/store/PremiumSuccessComponent";
import MembershipOwnedCard from "../components/store/MembershipOwnedCard";
import DonatePicker from "../components/store/DonatePicker";
import PurchaseProcessingOverlay from "../components/store/PurchaseProcessingOverlay";
import BundleComponent from "../components/store/BundleComponent";
import { OnboardingStackParamList } from "../navigation/types";
import { ICharacter } from "../types/character";
import { getBundles } from "../data/bundles";
import { Ionicons } from "@expo/vector-icons";
import CamNavBar from "../components/cam/CamNavBar";
import { UiStyleProvider } from "../context/UiStyleContext";
import { useUserSettingsSheet } from "../context/UserSettingsModalContext";
import { useResponsive } from "../utils/responsive";
import { useScale } from "../utils/scale";
import { useHeroesStore } from "../store/useHeroesStore";
import { useDemoUnlocks } from "../store/useDemoUnlocks";
import { isUnlockedFor, unlockOf } from "../game/unlocks";
import { DEMO_PURCHASES, purchaseItem, type PurchaseOutcome } from "../services/purchases";
import SkinCard from "../components/store/SkinCard";
import { fetchCatalogCharacterProducts } from "../api/catalog";
import { queryKeys } from "../api/queryKeys";
import { useAuthStore } from "../store/useUserStore";
import { IBundle } from "../types/bundle";
import { trackItemPurchased } from "../api/analytics";
import { alertPurchaseProblem, useStorePurchase } from "../hooks/useStorePurchase";
import { useLocalizedPrice } from "../hooks/useLocalizedPrice";
import SubscriptionDisclosure, {
  type DisclosurePlan,
} from "../components/store/SubscriptionDisclosure";
import LifetimeSubscriptionSheet from "../components/store/LifetimeSubscriptionSheet";
import {
  HERO_FALLBACK_CENTS,
  IAP_FALLBACK_PRICES,
  TIER_PLANS,
  tierPlanCents,
  type TierPlan,
} from "../services/iapConstants";
import { useEntitlements } from "../store/useEntitlements";
import ExpertComponent from "../components/store/ExpertComponent";
import ManageSubscriptionCard from "../components/premium/ManageSubscriptionCard";
import { STORE_CURRENCY } from "../game/unlocks";

type Nav = StackNavigationProp<OnboardingStackParamList, "Store">;


export type StoreHeroItem = ICharacter & {
  productId?: string;
  currency?: string;
};

// ── Section header ──────────────────────────────────────────────────────────
/** A store "aisle": small orange number, big condensed title, one plain line under it. */
function SectionHeader({
  index,
  title,
  subtitle,
  delay = 0,
}: {
  index: number;
  title: string;
  subtitle?: string;
  delay?: number;
}) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(22)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        delay,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        speed: 16,
        bounciness: 5,
        delay,
        useNativeDriver: true,
      } as any),
    ]).start();
  }, [fadeAnim, slideAnim, delay]);
  return (
    <Animated.View
      style={[
        sectionHeaderStyles.wrap,
        { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
      ]}
    >
      <View style={sectionHeaderStyles.numberRow}>
        <Text style={sectionHeaderStyles.number} maxFontSizeMultiplier={1}>
          {String(index).padStart(2, "0")}
        </Text>
        <View style={sectionHeaderStyles.rule} />
      </View>
      <Text style={sectionHeaderStyles.title} maxFontSizeMultiplier={1.1}>
        {title}
      </Text>
      {subtitle ? (
        <CustomText style={sectionHeaderStyles.subtitle}>{subtitle}</CustomText>
      ) : null}
    </Animated.View>
  );
}

const sectionHeaderStyles = createScaledStyles({
  wrap: { marginHorizontal: 20, marginTop: 36, marginBottom: 16 },
  numberRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  number: {
    color: TIKTOK_ACCENT,
    fontFamily: "Tektur-Bold",
    fontSize: 13,
    letterSpacing: 1,
  },
  rule: { flex: 1, height: 1, backgroundColor: "rgba(255,255,255,0.14)" },
  title: {
    color: "#FFFFFF",
    fontFamily: "SofiaSansExtraCondensed-Black",
    fontSize: 40,
    lineHeight: 42,
    textTransform: "uppercase",
    marginTop: 4,
  },
  subtitle: { color: "rgba(255,255,255,0.6)", fontSize: 14, marginTop: 2 },
});

// ── Store header (the character picture) ─────────────────────────────────────
const CHAR_SRC = {
  uri: "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/7ef4f29a-2bd9-4bf5-a5c3-d5f69fc4d254-shutupandtakemymoney.webp",
};

/**
 * The "shut up and take my money" picture at the top of the store. It sits
 * where it did when the logo was drawn over it; the Premium ticket now takes
 * the logo's place (see `useHeaderOverlap`).
 */
function StoreHeader() {
  const { htpOverlay } = useResponsive();
  const drop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(drop, { toValue: 1, speed: 12, bounciness: 9, useNativeDriver: true }).start();
  }, [drop]);
  return (
    <View style={{ alignItems: "center", paddingTop: Math.max(16, 72 + htpOverlay.top) }}>
      <Animated.View
        style={{
          opacity: drop,
          transform: [
            { translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] }) },
            { scale: drop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) },
          ],
        }}
      >
        <AppImage
          source={CHAR_SRC}
          style={{ width: htpOverlay.width, height: htpOverlay.height }}
          contentFit="contain"
        />
      </Animated.View>
    </View>
  );
}

/** How far the card under the picture comes up over it: where the logo's top used to be. */
function useHeaderOverlap() {
  const { htpOverlay } = useResponsive();
  return htpOverlay.height + htpOverlay.top;
}

// ── Animated gradient background with floating bubbles ───────────────────────
const BUBBLE_DEFS = [
  // purples — large & medium
  {
    left: "4%",
    size: 22,
    dur: 6000,
    delay: 0,
    opacity: 0.22,
    color: "#c084fc",
  },
  {
    left: "15%",
    size: 42,
    dur: 9200,
    delay: 1200,
    opacity: 0.12,
    color: "#a855f7",
  },
  {
    left: "28%",
    size: 14,
    dur: 5200,
    delay: 600,
    opacity: 0.26,
    color: "#d946ef",
  },
  {
    left: "44%",
    size: 36,
    dur: 11800,
    delay: 4200,
    opacity: 0.08,
    color: "#9333ea",
  },
  // pinks / magentas
  {
    left: "38%",
    size: 28,
    dur: 7800,
    delay: 2200,
    opacity: 0.16,
    color: "#f472b6",
  },
  {
    left: "53%",
    size: 48,
    dur: 12200,
    delay: 3800,
    opacity: 0.09,
    color: "#ec4899",
  },
  {
    left: "64%",
    size: 12,
    dur: 4600,
    delay: 400,
    opacity: 0.28,
    color: "#f9a8d4",
  },
  {
    left: "74%",
    size: 32,
    dur: 9600,
    delay: 6200,
    opacity: 0.1,
    color: "#db2777",
  },
  // blues / cyans / indigo
  {
    left: "71%",
    size: 24,
    dur: 7000,
    delay: 1700,
    opacity: 0.18,
    color: "#60a5fa",
  },
  {
    left: "84%",
    size: 38,
    dur: 10400,
    delay: 3000,
    opacity: 0.1,
    color: "#818cf8",
  },
  {
    left: "91%",
    size: 16,
    dur: 5800,
    delay: 700,
    opacity: 0.22,
    color: "#38bdf8",
  },
  {
    left: "7%",
    size: 44,
    dur: 13000,
    delay: 7400,
    opacity: 0.07,
    color: "#6366f1",
  },
  // golds / oranges
  {
    left: "9%",
    size: 30,
    dur: 8600,
    delay: 2900,
    opacity: 0.13,
    color: "#fbbf24",
  },
  {
    left: "33%",
    size: 12,
    dur: 4800,
    delay: 4600,
    opacity: 0.24,
    color: "#fde68a",
  },
  {
    left: "57%",
    size: 22,
    dur: 7400,
    delay: 1100,
    opacity: 0.16,
    color: "#fb923c",
  },
  {
    left: "80%",
    size: 18,
    dur: 6200,
    delay: 5000,
    opacity: 0.18,
    color: "#f59e0b",
  },
  // greens / teals
  {
    left: "20%",
    size: 10,
    dur: 3800,
    delay: 3500,
    opacity: 0.28,
    color: "#34d399",
  },
  {
    left: "48%",
    size: 46,
    dur: 14000,
    delay: 5800,
    opacity: 0.06,
    color: "#2dd4bf",
  },
  {
    left: "88%",
    size: 20,
    dur: 6800,
    delay: 640,
    opacity: 0.14,
    color: "#4ade80",
  },
  // extra small sparkles
  {
    left: "25%",
    size: 8,
    dur: 3400,
    delay: 1800,
    opacity: 0.32,
    color: "#e879f9",
  },
  {
    left: "60%",
    size: 6,
    dur: 2800,
    delay: 900,
    opacity: 0.35,
    color: "#a78bfa",
  },
  {
    left: "42%",
    size: 10,
    dur: 3600,
    delay: 6800,
    opacity: 0.3,
    color: "#fbbf24",
  },
  {
    left: "77%",
    size: 8,
    dur: 3000,
    delay: 2200,
    opacity: 0.32,
    color: "#60a5fa",
  },
  {
    left: "13%",
    size: 6,
    dur: 2600,
    delay: 4400,
    opacity: 0.38,
    color: "#c084fc",
  },
] as const;

function FloatingBubble({
  left,
  size,
  dur,
  delay,
  opacity,
  color,
}: {
  left: string;
  size: number;
  dur: number;
  delay: number;
  opacity: number;
  color: string;
}) {
  const { height } = useWindowDimensions();
  const posY = useRef(new Animated.Value(0)).current;
  const alpha = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const run = () => {
      posY.setValue(0);
      alpha.setValue(0);
      Animated.parallel([
        Animated.timing(posY, {
          toValue: -(height + size * 2),
          duration: dur,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(alpha, {
            toValue: opacity,
            duration: dur * 0.12,
            useNativeDriver: true,
          }),
          Animated.timing(alpha, {
            toValue: opacity * 0.8,
            duration: dur * 0.68,
            useNativeDriver: true,
          }),
          Animated.timing(alpha, {
            toValue: 0,
            duration: dur * 0.2,
            useNativeDriver: true,
          }),
        ]),
      ]).start(() => run());
    };
    const t = setTimeout(run, delay);
    return () => clearTimeout(t);
  }, [height, size, dur, delay, opacity, posY, alpha]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        bottom: -size,
        left: left as any,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: alpha,
        transform: [{ translateY: posY }],
      }}
    />
  );
}

// Gradient phases — clearly distinct hues so the shift is always visible
const G0 = {
  colors: ["#0d0030", "#150048", "#060020"] as const,
  locs: [0, 0.5, 1] as const,
};
// blue-violet — more blue
const G1 = {
  colors: ["#0a1a70", "#1e0068", "#061448"] as const,
  locs: [0, 0.55, 1] as const,
};
// deep magenta-purple — more red
const G2 = {
  colors: ["#4a0050", "#200028", "#380010"] as const,
  locs: [0, 0.45, 1] as const,
};
// indigo-teal (bright cool shift)
const G3 = {
  colors: ["#001a60", "#080e58", "#0a2040"] as const,
  locs: [0, 0.5, 1] as const,
};

function AnimatedStoreBackground({ scrollY }: { scrollY?: Animated.Value }) {
  // Each Animated.Value starts at a different point in its cycle → instant visual offset
  const p1 = useRef(new Animated.Value(0.7)).current;
  const p2 = useRef(new Animated.Value(0.2)).current;
  const p3 = useRef(new Animated.Value(0.85)).current;

  // Independent loops — NO Animated.delay (unreliable with native driver)
  // Visible color shift every 1.8 s
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(p1, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(p1, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(p2, {
          toValue: 1,
          duration: 3000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(p2, {
          toValue: 0,
          duration: 3000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(p3, {
          toValue: 0,
          duration: 3800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(p3, {
          toValue: 0.9,
          duration: 3800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [p1, p2, p3]);

  // Scroll-driven extra layer: fades in as user scrolls down
  const scrollOpacity = scrollY
    ? scrollY.interpolate({
        inputRange: [0, 250, 600],
        outputRange: [0, 0.5, 0.85],
        extrapolate: "clamp",
      })
    : 0;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Always-visible base */}
      <LinearGradient
        colors={G0.colors}
        locations={G0.locs}
        style={StyleSheet.absoluteFill}
      />
      {/* Phase 1 — blue-violet */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: p1 }]}>
        <LinearGradient
          colors={G1.colors}
          locations={G1.locs}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      {/* Phase 2 — deep magenta */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: p2 }]}>
        <LinearGradient
          colors={G2.colors}
          locations={G2.locs}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      {/* Phase 3 — indigo-teal */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: p3 }]}>
        <LinearGradient
          colors={G3.colors}
          locations={G3.locs}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      {/* Scroll-driven deepening */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { opacity: scrollOpacity }]}
      >
        <LinearGradient
          colors={["#0a0030", "#200060", "#0d0040"]}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      {/* Soft centre bloom */}
      <LinearGradient
        colors={["transparent", "rgba(147,51,234,0.14)", "transparent"]}
        start={{ x: 0.5, y: 0.15 }}
        end={{ x: 0.5, y: 0.85 }}
        style={StyleSheet.absoluteFill}
      />
      {BUBBLE_DEFS.map((b, i) => (
        <FloatingBubble key={i} {...b} />
      ))}
    </View>
  );
}

const DONATE_ICON_URI =
  "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/951b8784-dbee-4520-9cc5-091221b351d4-donateIcon.webp";

// ── Support card ─────────────────────────────────────────────────────────────
function SupportCard({ onDonate }: { onDonate: () => void }) {
  const { t } = useTranslation();
  const { width: screenW } = useWindowDimensions();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      delay: 500,
      useNativeDriver: true,
    }).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.06,
          duration: 700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [fadeAnim, pulseAnim]);

  // Phones: the icon is 40% of the card's inner width (as before). Tablets: the
  // card is measured (it may sit in the left half of the landscape store) and the
  // icon takes a third of it, capped, so text and button keep room.
  const { s: uiScale, sz: sz0 } = useScale();
  const [cardW, setCardW] = React.useState(0);
  const effectiveW = Math.min(screenW, sz0(640));
  const iconW =
    uiScale > 1 && cardW > 0
      ? Math.min(cardW * 0.32, sz0(170))
      : (effectiveW - sz0(40)) * 0.4;

  return (
    <Animated.View
      // Tablets: 100% of its column.
      style={[
        supportStyles.wrap,
        uiScale > 1 && { marginHorizontal: 0 },
        { opacity: fadeAnim },
      ]}
      onLayout={(e) => setCardW(e.nativeEvent.layout.width)}
    >
      <View style={supportStyles.inner}>
        {/* Donate icon — 40% width */}
        <Animated.View
          style={{ width: iconW, transform: [{ scale: pulseAnim }] }}
        >
          <Image
            source={{ uri: DONATE_ICON_URI }}
            style={{ width: iconW, height: iconW, alignSelf: "center" }}
            resizeMode="contain"
          />
        </Animated.View>

        {/* Text + button */}
        <View style={supportStyles.textWrap}>
          <CustomText style={supportStyles.title}>
            {t("store_support_title")}
          </CustomText>
          <CustomText style={supportStyles.body}>
            {t("store_support_body")}
          </CustomText>
          <Pressable style={supportStyles.btn} hitSlop={8} onPress={onDonate}>
            <LinearGradient
              colors={["#e11d48", "#be123c"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={supportStyles.btnGrad}
            >
              <CustomText style={supportStyles.btnText}>
                ❤️ {t("store_support_btn")}
              </CustomText>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

// ── Subscription terms (once, at the bottom of the store) ──────────────────
function usePlanPrice(plan: TierPlan): string {
  const fallback = tierPlanCents(plan);
  return useLocalizedPrice(TIER_PLANS[plan].sku, fallback.cents, fallback.currency);
}

/** The required plan/price/renewal/legal lines for every plan still on offer, shown once. */
function StoreSubscriptionTerms({
  showPremium,
  showExpert,
}: {
  showPremium: boolean;
  showExpert: boolean;
}) {
  const { t } = useTranslation();
  const premium = usePlanPrice("premium_monthly");
  const expertMonthly = usePlanPrice("expert_monthly");
  const expertForever = usePlanPrice("expert_lifetime");
  const plans: DisclosurePlan[] = [
    ...(showPremium ? [{ name: t("store_premium_name"), price: premium }] : []),
    ...(showExpert
      ? [
          { name: t("store_expert_title"), price: expertMonthly },
          { name: t("store_expert_title"), price: expertForever, lifetime: true },
        ]
      : []),
  ];
  if (plans.length === 0) return null;
  return (
    <SubscriptionDisclosure
      plans={plans}
      showRestore={false}
      style={{ marginHorizontal: scaleOnce(22), marginTop: scaleOnce(8), marginBottom: scaleOnce(24) }}
    />
  );
}

// ── Restore row ───────────────────────────────────────────────────────────────
function RestoreRow({
  onRestore,
  isLoading,
}: {
  onRestore: () => void;
  isLoading: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.restoreRow}>
      <Pressable onPress={onRestore} disabled={isLoading} hitSlop={12}>
        <CustomText style={styles.restoreText}>
          {isLoading ? t("store_restoring") : t("store_restore")}
        </CustomText>
      </Pressable>
    </View>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────
const StoreScreen = () => {
  const navigation = useNavigation<Nav>();
  const { openUserSettings } = useUserSettingsSheet();
  const { t } = useTranslation();
  const { isTablet, isLandscapeTablet, windowWidth } = useResponsive();
  const { sz } = useScale();
  const headerOverlap = useHeaderOverlap();
  const userId = useAuthStore((s) => s.user.id);
  const refreshEntitlements = useAuthStore((s) => s.refreshEntitlements);
  const ent = useEntitlements();
  const { isPremium, isExpert } = ent;

  const { restore, isLoading, state } = useStorePurchase();

  // Membership may have changed elsewhere (another device, a renewal).
  useEffect(() => {
    void refreshEntitlements();
  }, [refreshEntitlements]);
  const [successHero, setSuccessHero] = React.useState<ICharacter | null>(null);
  const [donationThanks, setDonationThanks] = React.useState(false);
  const [donatePickerOpen, setDonatePickerOpen] = React.useState(false);
  /** Between tapping Unlock and the confirmation, while previewing the flow. */
  const [previewProcessing, setPreviewProcessing] = React.useState(false);
  const [successBundle, setSuccessBundle] = React.useState<{
    bundle: IBundle;
    heroes: ICharacter[];
  } | null>(null);
  /** Lifetime tapped while a monthly plan is still billed: warn first. */
  const [lifetimeWarningOpen, setLifetimeWarningOpen] = React.useState(false);
  /** Which membership was just bought (its own success screen). */
  const [successTier, setSuccessTier] = React.useState<"PREMIUM" | "EXPERT" | null>(null);
  const scrollY = useRef(new Animated.Value(0)).current;

  const heroes = useHeroesStore((s) => s.heroes);
  const { data: catalogProducts = [] } = useQuery({
    queryKey: queryKeys.catalogCharacterProducts,
    queryFn: fetchCatalogCharacterProducts,
    staleTime: 5 * 60_000,
  });

  const demoUnlockedIds = useDemoUnlocks((s) => s.ids);
  const userUnlockedIds = useAuthStore((s) => s.user.unlockedCharacterIds);
  /** Everything this player already has (server, login, this session) — never offered. */
  const ownedIds = useMemo(
    () => new Set([...(userUnlockedIds ?? []), ...demoUnlockedIds]),
    [userUnlockedIds, demoUnlockedIds],
  );

  /** Every paid hero in the game with its store price, owned or not. */
  const allPaidHeroes = useMemo((): StoreHeroItem[] => {
    const byCharId = new Map(
      catalogProducts
        .filter((p) => p.itemRefId)
        .map((p) => [
          p.itemRefId!,
          {
            productId: p.productId,
            price: p.price / 100,
            discountPrice: p.discountPrice != null ? p.discountPrice / 100 : 0,
            currency: p.currency,
          },
        ]),
    );
    return heroes
      .filter((h) => !h.free)
      .map((h) => {
        const cat = byCharId.get(h.id);
        return {
          ...h,
          productId: cat?.productId,
          ...(cat && {
            price: cat.price,
            discountPrice: cat.discountPrice,
          }),
        };
      });
  }, [heroes, catalogProducts]);

  /** The paid heroes still to buy (Maniac Package owns every hero: none). */
  const paidHeroes = useMemo(
    () => (isExpert ? [] : allPaidHeroes.filter((h) => !isUnlockedFor(h, ownedIds))),
    [allPaidHeroes, ownedIds, isExpert],
  );
  /** "Heroes from …": one hero's store price (they all cost the same). */
  const heroPrice = useLocalizedPrice(
    paidHeroes[0] ? unlockOf(paidHeroes[0]).storeProductId : null,
    HERO_FALLBACK_CENTS,
  );

  // ── Bundles: which are offered, at what price, and what each unlocks ───────
  /**
   * Outfits for sale: sold (buy or "buy or earn"), not yet owned, and only for
   * heroes the player already has — a skin needs its hero.
   */
  const skinsForSale = useMemo(() => {
    if (isExpert) return [];
    const owned = ownedIds;
    const out: { skin: ICharacter; hero: ICharacter }[] = [];
    heroes.forEach((hero) => {
      if (!isUnlockedFor(hero, owned)) return;
      (hero.skins ?? []).forEach((skin) => {
        const mode = unlockOf(skin).mode;
        if (mode !== "BUY" && mode !== "BUY_OR_ACTION") return;
        if (isUnlockedFor(skin, owned, hero)) return;
        out.push({ skin, hero });
      });
    });
    return out;
  }, [heroes, ownedIds, isExpert]);

  const handleSkinBuy = async (skin: ICharacter, hero: ICharacter) => {
    const info = unlockOf(skin);
    setPreviewProcessing(true);
    const outcome = await purchaseItem({
      kind: "SKIN",
      characterIds: [skin.id],
      productId: info.productId,
      storeProductId: info.storeProductId,
    });
    setPreviewProcessing(false);
    if (outcome.success) {
      // The same celebration as a hero, showing the hero in the new outfit.
      setSuccessHero({ ...skin, name: `${hero.name} · ${skin.name}` });
    } else {
      alertPurchaseProblem(outcome, t);
    }
  };

  const storeBundles = useMemo(() => {
    const priceOf = (h: StoreHeroItem) =>
      h.discountPrice > 0 ? h.discountPrice : h.price;
    const offers: { bundle: IBundle; heroes: StoreHeroItem[] }[] = [];

    for (const bundle of getBundles(t)) {
      if (bundle.includesAllPaidHeroes) {
        // One fixed price, however many heroes are already owned: it also
        // unlocks every hero added later. Offered while one is still locked.
        if (paidHeroes.length === 0) continue;
        const packPrice = bundle.discountPrice;
        // Its worth: every paid hero in the game bought one by one.
        const fullPrice = Math.round(allPaidHeroes.reduce((sum, h) => sum + priceOf(h), 0) * 100) / 100;
        const savingPercent = fullPrice > packPrice ? Math.round((1 - packPrice / fullPrice) * 100) : 0;
        offers.push({
          heroes: paidHeroes,
          bundle: {
            ...bundle,
            price: fullPrice > packPrice ? fullPrice : packPrice,
            discountPrice: packPrice,
            discountPercentage: savingPercent,
            priceNote: savingPercent > 0 ? t("store_save_percent", { percent: savingPercent }) : undefined,
          },
        });
        continue;
      }
      if (bundle.heroSlugs) {
        const included = bundle.heroSlugs
          .map((slug) => paidHeroes.find((h) => h.slug === slug))
          .filter((h): h is StoreHeroItem => !!h);
        // `paidHeroes` holds only locked heroes: a fixed bundle is offered
        // only while the player owns none of its heroes.
        if (included.length !== bundle.heroSlugs.length) continue;
        offers.push({ bundle, heroes: included });
        continue;
      }
      offers.push({ bundle, heroes: [] });
    }
    return offers;
  }, [paidHeroes, allPaidHeroes, t]);

  // ── Purchase handlers ──────────────────────────────────────────────────────
  const failed = (outcome: PurchaseOutcome) => alertPurchaseProblem(outcome, t);

  const buyTier = async (plan: TierPlan) => {
    setPreviewProcessing(true);
    const outcome = await purchaseItem({ kind: "TIER", plan });
    setPreviewProcessing(false);
    if (!outcome.success) {
      failed(outcome);
      return;
    }
    setSuccessTier(TIER_PLANS[plan].tier);
    const price = tierPlanCents(plan);
    if (!DEMO_PURCHASES) void trackItemPurchased({
      playerId: userId,
      userId,
      itemType: "subscription",
      itemId: TIER_PLANS[plan].sku,
      // Analytics money is in cents, like every price in the database.
      price: price.cents,
      currency: price.currency,
      quantity: 1,
    }).catch(() => {});
  };

  // A lifetime bought over a monthly subscription: the store keeps billing
  // the subscription until it is cancelled there, so say so before buying.
  const handleTierBuy = (plan: TierPlan) => {
    if (TIER_PLANS[plan].lifetime && ent.server.hasActiveStoreSubscription) {
      setLifetimeWarningOpen(true);
      return;
    }
    void buyTier(plan);
  };

  const handlePremiumBuy = () => handleTierBuy("premium_monthly");

  const handleHeroBuy = async (hero: StoreHeroItem) => {
    const info = unlockOf(hero);
    setPreviewProcessing(true);
    const outcome = await purchaseItem(
      {
        kind: "HERO",
        characterIds: [hero.id],
        productId: info.productId ?? hero.productId ?? null,
        storeProductId: info.storeProductId,
      },
    );
    setPreviewProcessing(false);
    if (!outcome.success) {
      failed(outcome);
      return;
    }
    setSuccessHero(hero);
    if (!DEMO_PURCHASES) void trackItemPurchased({
      playerId: userId,
      userId,
      itemType: "character",
      itemId: hero.productId ?? hero.id,
      price: Math.round((hero.discountPrice > 0 ? hero.discountPrice : hero.price) * 100),
      currency: hero.currency ?? STORE_CURRENCY,
      quantity: 1,
    }).catch(() => {});
  };

  const handleBundleBuy = async (bundle: IBundle) => {
    // The heroes are captured now: once unlocked they leave the store lists.
    const unlocked = {
      bundle,
      heroes: storeBundles.find((o) => o.bundle.id === bundle.id)?.heroes ?? [],
    };
    setPreviewProcessing(true);
    const outcome = await purchaseItem(
      {
        kind: "BUNDLE",
        characterIds: unlocked.heroes.map((h) => h.id),
        productId: bundle.productId,
        storeProductId: bundle.storeProductId,
      },
    );
    setPreviewProcessing(false);
    if (!outcome.success) {
      failed(outcome);
      return;
    }
    setSuccessBundle(unlocked);
    if (!DEMO_PURCHASES) void trackItemPurchased({
      playerId: userId,
      userId,
      itemType: "bundle",
      itemId: bundle.productId ?? bundle.id,
      price: Math.round((bundle.discountPrice > 0 ? bundle.discountPrice : bundle.price) * 100),
      currency: bundle.currency,
      quantity: 1,
    }).catch(() => {});
  };

  // Opened from Profile's "Support the game": the same as tapping "Support the
  // dev" here. Once per opening (the param is cleared so going back and forth
  // does not repeat it).
  const route = useRoute<RouteProp<OnboardingStackParamList, "Store">>();
  const donateOnOpen = route.params?.donate === true;
  useEffect(() => {
    if (!donateOnOpen) return;
    navigation.setParams({ donate: undefined });
    void handleDonate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [donateOnOpen]);

  // "Support the game" first asks how much (fixed tips: €1-10, or €50-250).
  const handleDonate = () => setDonatePickerOpen(true);

  const handleTip = async (sku: string) => {
    setDonatePickerOpen(false);
    setPreviewProcessing(true);
    const outcome = await purchaseItem({ kind: "TIP", sku });
    setPreviewProcessing(false);
    if (!outcome.success) {
      failed(outcome);
      return;
    }
    setDonationThanks(true);
    const price = IAP_FALLBACK_PRICES[sku];
    if (!DEMO_PURCHASES && price) void trackItemPurchased({
      playerId: userId,
      userId,
      itemType: "tip",
      itemId: sku,
      price: price.cents,
      currency: price.currency,
      quantity: 1,
    }).catch(() => {});
  };

  const handleRestore = () => restore();

  const storeLeft = (
    <>
            {/* ── Store Header — logo + character ───────────────────── */}
            <StoreHeader />

            {/* ── Membership ────────────────────────────────────────────── */}
            {!isPremium && (
              <>
                <PremiumComponent
                  showDisclosure={false}
                  onSelect={() => void handlePremiumBuy()}
                  loading={isLoading}
                  style={{ marginTop: -headerOverlap * 0.35 }}
                />
              </>
            )}

            {isPremium && (
              <MembershipOwnedCard
                tier={isExpert ? "EXPERT" : "PREMIUM"}
                lifetime={ent.lifetime}
                style={{ marginTop: -headerOverlap * 0.6 }}
              />
            )}

            {/* Expert: offered to everyone below it (Premium members too). */}
            {!isExpert && (
              <>
                <ExpertComponent
                  showDisclosure={false}
                  onSelect={handleTierBuy}
                  loading={isLoading}
                />
              </>
            )}

            <ManageSubscriptionCard style={styles.manageCard} />

    </>
  );
  const storeHeroes = (
    <>
            {/* ── Heroes ────────────────────────────────────────────────── */}
            {paidHeroes.length > 0 && (
              <>
                <SectionHeader
                  index={1}
                  title={t("store_heroes_section")}
                  subtitle={t("store_heroes_subtitle", {
                    count: paidHeroes.length,
                    price: heroPrice,
                  })}
                  delay={180}
                />
                <HeroSliderComponent
                  data={paidHeroes}
                  itemSize={sz(128)}
                  gap={sz(12)}
                  sidePadding={sz(20)}
                  wrap={isTablet}
                  onSelect={handleHeroBuy}
                />
              </>
            )}

    </>
  );
  const storeBundlesNode = (
    <>
            {/* ── Bundles ───────────────────────────────────────────────── */}
            {storeBundles.length > 0 && (
              <SectionHeader
                index={paidHeroes.length > 0 ? 2 : 1}
                title={t("store_bundles_section")}
                subtitle={t("store_bundles_subtitle")}
                delay={260}
              />
            )}
            {storeBundles.map(({ bundle }, i) => (
              <BundleComponent
                key={bundle.id}
                item={bundle}
                onSelect={handleBundleBuy}
                delay={300 + i * 100}
                scrollY={scrollY}
              />
            ))}

    </>
  );
  const storeSkins = (
    <>
            {/* ── Outfits ───────────────────────────────────────────────── */}
            {skinsForSale.length > 0 && (
              <>
                <SectionHeader
                  index={1 + (paidHeroes.length > 0 ? 1 : 0) + (storeBundles.length > 0 ? 1 : 0)}
                  title={t("store_skins_section")}
                  subtitle={t("store_skins_subtitle")}
                  delay={340}
                />
                <ScrollView
                  horizontal={!isTablet}
                  showsHorizontalScrollIndicator={false}
                  scrollEnabled={!isTablet}
                  contentContainerStyle={{
                    gap: sz(12),
                    paddingVertical: sz(4),
                    paddingHorizontal: sz(20),
                    ...(isTablet ? { flexDirection: "row", flexWrap: "wrap" } : null),
                  }}
                >
                  {skinsForSale.map(({ skin, hero }) => (
                    <SkinCard
                      key={skin.id}
                      skin={skin}
                      hero={hero}
                      onBuy={(s, h) => void handleSkinBuy(s, h)}
                    />
                  ))}
                </ScrollView>
              </>
            )}

    </>
  );
  const storeFooter = (
    <>
            {/* ── Footer ────────────────────────────────────────────────── */}
            <SupportCard onDonate={() => void handleDonate()} />
            <RestoreRow
              onRestore={handleRestore}
              isLoading={isLoading && state === "loading"}
            />
            {/* Subscription terms: once, at the very bottom of the store. */}
            <StoreSubscriptionTerms showPremium={!isPremium} showExpert={!isExpert} />
    </>
  );

  return (
    <FullBleedStack
      rootStyle={styles.root}
      backdrop={<AnimatedStoreBackground scrollY={scrollY} />}
    >
      <UiStyleProvider value="tiktok">
      <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
        <CamNavBar
          title={t("menu_store_btn")}
          backLabel={t("back_btn")}
          onBack={() => navigateBackSafe(navigation)}
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("game_settings")}
              hitSlop={8}
              onPress={() => openUserSettings()}
            >
              <Ionicons name="settings-outline" size={22} color="#FFFFFF" />
            </Pressable>
          }
        />

        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            isTablet && { alignItems: "center" },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: scrollY } } }],
            { useNativeDriver: false },
          )}
        >
          <View
            style={[
              { width: "100%" },
              isTablet && { maxWidth: "88%" },
              isLandscapeTablet && {
                maxWidth: Math.min(windowWidth * 0.94, sz(1180)),
              },
            ]}
          >
            {isLandscapeTablet ? (
              // Landscape iPad: membership, bundles and support on the left;
              // heroes and outfits on the right.
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: sz(16) }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  {storeLeft}
                  {storeBundlesNode}
                  {storeFooter}
                </View>
                <View style={{ flex: 1.15, minWidth: 0 }}>
                  {storeHeroes}
                  {storeSkins}
                </View>
              </View>
            ) : (
              <>
                {storeLeft}
                {storeHeroes}
                {storeBundlesNode}
                {storeSkins}
                {storeFooter}
              </>
            )}
          </View>
        </ScrollView>

        {/* ── Overlays ──────────────────────────────────────────────── */}
        {isLoading && <LoadingComponent />}
        {previewProcessing && <PurchaseProcessingOverlay />}

        {successHero && (
          <SuccessComponent
            visible={!!successHero}
            hero={successHero}
            onContinue={() => setSuccessHero(null)}
          />
        )}

        {successBundle && (
          <BundleSuccessComponent
            bundle={successBundle.bundle}
            heroes={successBundle.heroes}
            onContinue={() => setSuccessBundle(null)}
          />
        )}

        <DonatePicker
          visible={donatePickerOpen}
          loading={isLoading}
          onClose={() => setDonatePickerOpen(false)}
          onConfirm={(sku) => void handleTip(sku)}
        />

        {donationThanks && (
          <DonationThanksComponent onContinue={() => setDonationThanks(false)} />
        )}

        <LifetimeSubscriptionSheet
          visible={lifetimeWarningOpen}
          onClose={() => setLifetimeWarningOpen(false)}
          onBuyAnyway={() => {
            setLifetimeWarningOpen(false);
            void buyTier("expert_lifetime");
          }}
        />

        {successTier && (
          <PremiumSuccessComponent tier={successTier} onContinue={() => setSuccessTier(null)} />
        )}
      </SafeAreaView>
      </UiStyleProvider>
    </FullBleedStack>
  );
};

const styles = createScaledStyles({
  root: { flex: 1, backgroundColor: "#0a0314" },
  safe: { flex: 1, backgroundColor: "transparent" },
  scroll: {
    paddingTop: 16,
    paddingBottom: 16,
  },

  manageCard: { marginHorizontal: 16, marginTop: 12, width: "auto" },

  // ── Restore row
  restoreRow: {
    alignItems: "center",
    marginTop: 32,
    marginBottom: 12,
  },
  restoreText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 14,
    textDecorationLine: "underline",
  },

});

const supportStyles = createScaledStyles({
  wrap: {
    marginHorizontal: 20,
    marginTop: 28,
    marginBottom: 4,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  inner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "rgba(255,255,255,0.04)",
    padding: 18,
  },
  textWrap: { flex: 1, gap: 8 },
  title: { color: "rgba(255,255,255,0.82)", fontSize: 14, fontWeight: "700" },
  body: { color: "rgba(255,255,255,0.42)", fontSize: 12, lineHeight: 18 },
  btn: { alignSelf: "flex-start", borderRadius: 10, overflow: "hidden" },
  btnGrad: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  btnText: { color: "#fff", fontSize: 12, fontWeight: "800" },
});

export default StoreScreen;
