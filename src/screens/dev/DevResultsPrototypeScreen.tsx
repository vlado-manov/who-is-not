// src/screens/dev/DevResultsPrototypeScreen.tsx
/**
 * Dev lab prototype: a new structure for the question results screen
 * (pick = one vote pair per page, number / rate = average + list,
 * input = one answer card per player). Static sample data, no game state;
 * it only shows the layout with our current backgrounds and colours.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  ImageBackground,
  ImageSourcePropType,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import FullBleedStack from "../../components/FullBleedStack";
import AppImage from "../../components/AppImage";
import CustomText from "../../components/common/CustomText";
import CustomButton from "../../components/common/CustomButton";
import { backgrounds } from "../../../assets/backgrounds";
import { game_images } from "../../../assets/images";
import ResultsAmbience from "../../components/game/ResultsAmbience";
import AudioManager from "../../utils/audioManager";
import { useHeroesStore } from "../../store/useHeroesStore";
import { OnboardingStackParamList } from "../../navigation/types";
import { useScale } from "../../utils/scale";
import { useResponsive } from "../../utils/responsive";

export type ResultsPrototypeType = "pick" | "number" | "rate" | "input";

const RESULTS_BG_URI =
  "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/9f825a2a-5bf9-4f27-ae1d-8ca5de20f3d5-bg-results3.webp";

const INK = "#592410";
const INK_SOFT = "#762a05";
const CREAM = "#fff4d6";
const CREAM_DEEP = "#f6dfb4";
const ACCENT = "#E8590C";

const NAMES = ["Kai", "George", "Maria", "Leo", "Nina"];

const QUESTIONS: Record<ResultsPrototypeType, string> = {
  pick: "Who would secretly eat a snack at midnight and deny it?",
  number: "How many hours a day do you spend on your phone?",
  rate: "Rate your mood today (1-10).",
  input: "In one word: what's your plan for the weekend?",
};

const NUMBER_ANSWERS = [5, 3, 8, 4, 6];
const RATE_ANSWERS = [8, 3, 6, 7, 9];
const INPUT_ANSWERS = ["Sleep 😴", "Party! 🎉", "Coding my new project 💻", "Hiking", "Netflix and pizza"];

type Player = { id: string; name: string; avatar?: ImageSourcePropType };

type Route = RouteProp<OnboardingStackParamList, "DevResultsPrototype">;

export default function DevResultsPrototypeScreen() {
  const navigation = useNavigation();
  const { params } = useRoute<Route>();
  const [type, setType] = useState<ResultsPrototypeType>(params?.type ?? "pick");
  /** Bumped on every tab tap, so even the current tab replays its entrance. */
  const [replay, setReplay] = useState(0);
  const heroes = useHeroesStore((s) => s.heroes);
  const { sz } = useScale();
  const { isTablet } = useResponsive();

  const players = useMemo<Player[]>(() => {
    const withImage = heroes.filter((h) => h.profileImage);
    return NAMES.map((name, i) => ({
      id: `proto-${i}`,
      name,
      avatar: withImage[i % Math.max(1, withImage.length)]?.profileImage,
    }));
  }, [heroes]);

  return (
    <FullBleedStack rootStyle={styles.root} backdrop={<Backdrop />}>
      <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
        <View style={styles.topRow}>
          <Pressable hitSlop={10} onPress={() => navigation.goBack()} style={styles.exitBtn}>
            <Ionicons name="chevron-back" size={sz(18)} color={CREAM} />
            <CustomText variant="p-small" textColor={CREAM} style={styles.bold}>
              Lab
            </CustomText>
          </Pressable>
          {/* Prototype only: switch the question type in place. */}
          <View style={styles.typeTabs}>
            {(["pick", "number", "rate", "input"] as const).map((k) => (
              <Pressable
                key={k}
                onPress={() => {
                  setType(k);
                  setReplay((n) => n + 1);
                }}
                style={[styles.typeTab, type === k && styles.typeTabOn]}
              >
                <CustomText
                  variant="p-xsmall"
                  textColor={type === k ? INK : CREAM}
                  style={styles.bold}
                >
                  {k}
                </CustomText>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={[styles.column, isTablet && { maxWidth: sz(560) }]}>
          {type === "pick" && <PickResults key={`pick-${replay}`} players={players} />}
          {(type === "number" || type === "rate") && (
            <NumberResults
              key={`${type}-${replay}`}
              players={players}
              type={type}
              answers={type === "number" ? NUMBER_ANSWERS : RATE_ANSWERS}
            />
          )}
          {type === "input" && <InputResults key={`input-${replay}`} players={players} />}
        </View>
      </SafeAreaView>
    </FullBleedStack>
  );
}

function Backdrop() {
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "#0a0a0a" }]} />
      <AppImage source={{ uri: RESULTS_BG_URI }} style={StyleSheet.absoluteFill} contentFit="cover" />
      <BlurView intensity={20} tint="dark" style={StyleSheet.absoluteFill} pointerEvents="none" />
      <ResultsAmbience />
    </View>
  );
}

/**
 * One question header for every results type: the "Question results" badge
 * sitting on the top edge of the original results plate (bg005, "The question
 * is", rules, the question in Sofia Sans Extra Condensed).
 */
function QuestionHeader({ question }: { question: string }) {
  const { t } = useTranslation();
  const op = useRef(new Animated.Value(0)).current;
  const sc = useRef(new Animated.Value(40)).current;
  const shake = useRef(new Animated.Value(0)).current;

  // Same slam as the Question / Results screens: scale 40 -> 1 with back
  // easing and the title splash sound, then a short shake on landing.
  useEffect(() => {
    const shakeStep = (toValue: number) =>
      Animated.timing(shake, { toValue, duration: 50, useNativeDriver: true });
    const anim = Animated.sequence([
      Animated.parallel([
        Animated.timing(sc, {
          toValue: 1,
          duration: 300,
          easing: Easing.out(Easing.back(3)),
          useNativeDriver: true,
        }),
        Animated.timing(op, { toValue: 1, duration: 160, useNativeDriver: true }),
      ]),
      Animated.sequence([shakeStep(1), shakeStep(-1), shakeStep(1), shakeStep(0)]),
    ]);
    const timer = setTimeout(() => {
      AudioManager.playRevealTitleSplash();
      anim.start();
    }, 120);
    return () => {
      clearTimeout(timer);
      anim.stop();
    };
  }, [op, sc, shake]);

  return (
    <Animated.View
      style={[
        styles.headerWrap,
        {
          opacity: op,
          transform: [
            { scale: sc },
            { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] }) },
          ],
        },
      ]}
    >
      <View style={styles.plateShadow}>
        <ImageBackground
          source={backgrounds.bg005}
          resizeMode="stretch"
          imageStyle={{ borderRadius: 18 }}
          style={styles.plate}
        >
          <CustomText
            variant="p"
            className="text-center"
            textColor={INK_SOFT}
            sizeDelta={2}
            style={{ fontFamily: "Onest-SemiBold" }}
          >
            {t("results_the_question_is")}
          </CustomText>
          <View style={styles.plateDivider} />
          <CustomText
            variant="h5"
            className="text-center"
            textColor={INK}
            allowWrap
            sizeDelta={10}
            style={{ fontFamily: "SofiaSansExtraCondensed-SemiBold" }}
          >
            {question}
          </CustomText>
          <View style={styles.plateDivider} />
        </ImageBackground>
      </View>
      <Enter from="pop" delay={480} tilt={-10} style={styles.badge}>
        <Ionicons name="stats-chart" size={16} color={ACCENT} />
        <CustomText variant="p-small" textColor={INK_SOFT} style={styles.bold}>
          Question results
        </CustomText>
      </Enter>
    </Animated.View>
  );
}

/** Profile images are finished art: shown as they are, no frame, no rounding. */
function Avatar({ player, size }: { player: Player; size: number }) {
  if (!player.avatar) return <View style={{ width: size, height: size }} />;
  return <AppImage source={player.avatar} style={{ width: size, height: size }} contentFit="contain" />;
}

function NextButton({ title, onPress, delay = 450 }: { title: string; onPress: () => void; delay?: number }) {
  return (
    <Enter from="bottom" delay={delay} distance={120}>
    <CustomButton
      title={title}
      appearance="primary"
      btnSize="md"
      fontSize="md"
      fullWidth
      backgroundImage={backgrounds.bg026}
      glow
      glowColor="rgba(41,255,25,0.8)"
      shadowColor="#005f07"
      onPress={onPress}
    />
    </Enter>
  );
}

type EnterFrom = "top" | "bottom" | "left" | "right" | "pop";

/**
 * Plays a springy entrance once, on mount (tab switches remount the screen, so
 * it replays). `from` sets the direction; `tilt` adds a little spin-in.
 */
function Enter({
  from,
  delay = 0,
  distance = 90,
  tilt = 0,
  pop = false,
  style,
  children,
}: {
  from: EnterFrom;
  delay?: number;
  distance?: number;
  tilt?: number;
  /** Plays the answer pop (as on the Results screen) when it starts. */
  pop?: boolean;
  style?: object;
  children: React.ReactNode;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.spring(v, {
      toValue: 1,
      delay,
      friction: 6,
      tension: 110,
      useNativeDriver: true,
    });
    anim.start();
    const sound = pop ? setTimeout(() => AudioManager.playAnswerPop(), delay) : undefined;
    return () => {
      anim.stop();
      if (sound) clearTimeout(sound);
    };
  }, [v, delay, pop]);

  const offset = v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] });
  const neg = v.interpolate({ inputRange: [0, 1], outputRange: [-distance, 0] });
  const move =
    from === "top"
      ? [{ translateY: neg }]
      : from === "bottom"
        ? [{ translateY: offset }]
        : from === "left"
          ? [{ translateX: neg }]
          : from === "right"
            ? [{ translateX: offset }]
            : [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }];

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }),
          transform: [
            ...move,
            { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${tilt}deg`, "0deg"] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Counts from 0 up to `value` (JS-driven text; short and only once). */
function CountUp({ value, delay }: { value: number; delay: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const v = new Animated.Value(0);
    const id = v.addListener(({ value: x }) => setShown(x));
    const anim = Animated.timing(v, {
      toValue: value,
      duration: 700,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => {
      anim.stop();
      v.removeListener(id);
    };
  }, [value, delay]);
  return (
    <CustomText variant="h1" textColor="#ffffff" style={styles.avgValue}>
      {shown.toFixed(1)}
    </CustomText>
  );
}

// ── PICK: one "voter → target" pair per page ─────────────────────────────────
function PickResults({ players }: { players: Player[] }) {
  const pairs = useMemo(
    () => players.map((p, i) => ({ voter: p, target: players[(i + 2) % players.length] })),
    [players],
  );
  const [page, setPage] = useState(0);
  const last = page === pairs.length - 1;
  const pair = pairs[page];

  return (
    <View style={styles.fill}>
      <QuestionHeader question={QUESTIONS.pick} />
      <View style={styles.centerArea}>
        {/* keyed by page: every Next replays the entrance */}
        <View key={page} style={styles.pairRow}>
          <Enter from="left" delay={page === 0 ? 620 : 0} distance={160} tilt={-14} pop style={styles.pairSlot}>
            <PairCard player={pair.voter} />
          </Enter>
          <Enter from="pop" delay={page === 0 ? 860 : 220} tilt={-30} style={styles.pairArrow}>
            <AppImage source={game_images.rightArrow} style={styles.fillBox} contentFit="contain" />
          </Enter>
          <Enter from="right" delay={page === 0 ? 740 : 110} distance={160} tilt={14} pop style={styles.pairSlot}>
            <PairCard player={pair.target} />
          </Enter>
        </View>
      </View>
      <NextButton
        delay={960}
        title={last ? "Continue" : "Next"}
        onPress={() => setPage((p) => (last ? 0 : p + 1))}
      />
    </View>
  );
}

function PairCard({ player }: { player: Player }) {
  return (
    <View style={styles.pairCard}>
      <Avatar player={player} size={118} />
      <CustomText variant="h4-headline" textColor={INK} style={styles.center} numberOfLines={1}>
        {player.name}
      </CustomText>
    </View>
  );
}

// ── NUMBER / RATE: big average + one row per player ──────────────────────────
function NumberResults({
  players,
  type,
  answers,
}: {
  players: Player[];
  type: "number" | "rate";
  answers: number[];
}) {
  const rows = players.slice(0, 4).map((p, i) => ({ player: p, value: answers[i] }));
  const avg = rows.reduce((s, r) => s + r.value, 0) / rows.length;

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        <QuestionHeader question={QUESTIONS[type]} />
        <View style={styles.sheet}>
          <Enter from="pop" delay={620} tilt={6} pop>
          <ImageBackground
            source={backgrounds.bg015}
            resizeMode="cover"
            imageStyle={{ borderRadius: 22 }}
            style={styles.avgCard}
          >
            <CustomText variant="p-small" textColor={CREAM} style={styles.avgLabel}>
              {type === "rate" ? "AVERAGE RATING" : "AVERAGE ANSWER"}
            </CustomText>
            <View style={styles.avgRow}>
              <Ionicons name="sparkles" size={26} color="#F0A020" />
              <CountUp value={avg} delay={720} />
              <Ionicons name="sparkles" size={26} color="#F0A020" />
            </View>
          </ImageBackground>
          </Enter>

          <View style={{ gap: 10 }}>
            {rows.map(({ player, value }, i) => (
              <Enter
                key={player.id}
                from={i % 2 === 0 ? "left" : "right"}
                delay={820 + i * 110}
                pop
                distance={140}
                tilt={i % 2 === 0 ? -6 : 6}
              >
              <View style={styles.listRow}>
                <Avatar player={player} size={52} />
                <CustomText variant="h5" textColor={INK} style={[styles.bold, { flex: 1 }]} numberOfLines={1}>
                  {player.name}
                </CustomText>
                <View style={styles.valuePill}>
                  <CustomText variant="h4-headline" textColor={INK}>
                    {value}
                  </CustomText>
                </View>
              </View>
              </Enter>
            ))}
          </View>
        </View>
      </ScrollView>
      <NextButton title="Next question" delay={1300} onPress={() => {}} />
    </View>
  );
}

// ── INPUT: one card per player, avatar left, answer bubble right ─────────────
function InputResults({ players }: { players: Player[] }) {
  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        <QuestionHeader question={QUESTIONS.input} />
        {players.slice(0, 4).map((player, i) => (
          <Enter
            key={player.id}
            from={i % 2 === 0 ? "right" : "left"}
            delay={640 + i * 120}
            pop
            distance={180}
            tilt={i % 2 === 0 ? 8 : -8}
          >
          <View style={styles.inputCard}>
            <Avatar player={player} size={72} />
            <View style={{ flex: 1, gap: 6 }}>
              <CustomText variant="p" textColor={INK} style={styles.bold}>
                {player.name}
              </CustomText>
              <View style={styles.bubble}>
                <CustomText variant="h5" textColor={INK}>
                  {INPUT_ANSWERS[i]}
                </CustomText>
              </View>
            </View>
          </View>
          </Enter>
        ))}
      </ScrollView>
      <NextButton title="Continue" delay={1200} onPress={() => {}} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0a0a0a" },
  safe: { flex: 1, backgroundColor: "transparent" },
  bold: { fontWeight: "800" },
  center: { textAlign: "center" },
  fill: { flex: 1, gap: 16, paddingBottom: 12 },
  column: { flex: 1, width: "100%", alignSelf: "center", paddingHorizontal: 16 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  exitBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(89,36,16,0.55)",
    borderWidth: 1,
    borderColor: "rgba(255,244,214,0.35)",
  },
  typeTabs: { flexDirection: "row", gap: 6 },
  typeTab: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(89,36,16,0.55)",
  },
  typeTabOn: { backgroundColor: CREAM },

  headerWrap: { paddingTop: 16 },
  plateShadow: {
    shadowColor: "#fff",
    shadowOpacity: 1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 14,
  },
  plate: {
    borderRadius: 18,
    paddingHorizontal: 32,
    paddingTop: 30,
    paddingBottom: 22,
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "rgba(251,192,32,1)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(160,110,60,0.7)",
  },
  plateDivider: {
    width: "88%",
    height: 1,
    marginVertical: 8,
    backgroundColor: "rgba(89,36,16,0.5)",
  },
  centerArea: { flex: 1, justifyContent: "center" },
  pairRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  pairSlot: { width: "45%" },
  fillBox: { width: "100%", height: "100%" },
  pairCard: {
    width: "100%",
    alignItems: "center",
    gap: 10,
    paddingVertical: 20,
    paddingHorizontal: 8,
    borderRadius: 24,
    backgroundColor: CREAM,
    borderWidth: 3,
    borderColor: CREAM_DEEP,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  pairArrow: {
    position: "absolute",
    left: "50%",
    marginLeft: -32,
    width: 64,
    height: 64,
    zIndex: 2,
  },

  scrollBody: { gap: 14, paddingBottom: 8 },
  sheet: { gap: 14 },
  badge: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    borderWidth: 1,
    borderColor: "rgba(160,110,60,0.45)",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: CREAM_DEEP,
  },
  avgCard: {
    borderRadius: 22,
    overflow: "hidden",
    paddingVertical: 18,
    alignItems: "center",
    gap: 2,
  },
  avgLabel: { letterSpacing: 3, fontWeight: "700" },
  avgRow: { flexDirection: "row", alignItems: "center", gap: 18 },
  avgValue: { fontSize: 72, lineHeight: 84, fontWeight: "900" },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: "rgba(255,244,214,0.94)",
  },
  valuePill: {
    minWidth: 64,
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: CREAM_DEEP,
  },

  inputCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 24,
    backgroundColor: CREAM,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  bubble: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: CREAM_DEEP,
  },
});
