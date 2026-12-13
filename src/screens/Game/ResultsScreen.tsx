import TabletSplit from "../../components/common/TabletSplit";
import { resolvePlayerHero } from "../../game/resolvePlayerHero";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  ImageBackground,
  ScrollView,
  ImageSourcePropType,
  StyleSheet,
  Pressable,
  Animated,
  Easing,
  useWindowDimensions,
} from "react-native";
import AppImage from "../../components/AppImage";
import { BlurTargetView, BlurView } from "expo-blur";
import FullBleedStack from "../../components/FullBleedStack";
import ResultsAmbience from "../../components/game/ResultsAmbience";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";

import { backgrounds } from "../../../assets/backgrounds";

import CustomText from "../../components/common/CustomText";
import CamButton from "../../components/cam/CamButton";
import CamText from "../../components/cam/CamText";
import CustomButton from "../../components/common/CustomButton";

import { useQueryClient } from "@tanstack/react-query";
import {
  getAnalyticsGameId,
  useGameStore,
  Player,
} from "../../store/useGameStore";
import { recordDiscussionEnded } from "../../analytics/runMetrics";
import { IQuestion } from "../../types/question";
import { GameStackParamList } from "../../navigation/types";
import { queryKeys } from "../../api/queryKeys";
import { useSyncHeroesStore } from "../../api/hooks/useSyncHeroesStore";
import { game_images } from "../../../assets/images";
import AudioManager from "../../utils/audioManager";
import { useHeroesStore } from "../../store/useHeroesStore";
import { useTranslation } from "react-i18next";
import { usePreventBack } from "../../hooks/usePreventBack";
import { useMultiplayerPhaseGate } from "../../hooks/useMultiplayerPhaseGate";
import { GameMode } from "../../api/analytics";
import { sendPlayerReady } from "../../api/multiplayerSync";
import {
  sendMultiplayerRelay,
  subscribeMultiplayerRelay,
} from "../../api/multiplayerRelay";
import {
  DISCUSSION_SKIP_VOTE_MESSAGE_TYPE,
  mpPhasePreVote,
} from "../../constants/onlineLobby";
import OnlineWaitPlayersOverlay from "../../components/online/OnlineWaitPlayersOverlay";
import { getOnlinePlayerIndex } from "../../utils/onlinePlayerIndex";
import { PARTY_ABSOLUTE_MAX } from "../../game/playerLimits";
import type { ScrollViewInstance, ViewInstance } from "react-native";
import GameCoach from "../../components/game/GameCoach";
import { Ionicons } from "@expo/vector-icons";
import { useFirstGameGuide } from "../../game/useFirstGameGuide";
import { createScaledStyles, useScale, scaleOnce } from "../../utils/scale";

type Nav = StackNavigationProp<GameStackParamList, "Results">;

type Character = {
  id: string;
  slug?: string;
  profileImage: ImageSourcePropType;
  rateImage?: ImageSourcePropType | null;
};

type ScreenPhase = "answers" | "title" | "timer_intro" | "running";

/** Max animated answer slots — enough for any game configuration. */
const MAX_ANS = PARTY_ABSOLUTE_MAX;

const INK = "#592410";
const CREAM = "#fff4d6";
const CREAM_DEEP = "#f6dfb4";
const ACCENT = "#E8590C";

const DISCUSSION_COUNTDOWN_FRAME_URI =
  "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/3db0af2c-1a13-4110-96e2-b79348d66976-border1.webp";

/** One decimal ("7.0"); very large numbers are rounded so the card stays one line. */
function formatAverage(n: number): string {
  return Math.abs(n) >= 1000 ? Math.round(n).toString() : n.toFixed(1);
}

/** Profile images are finished art: shown as they are, no frame, no rounding. */
function ProfileArt({ source, size }: { source: ImageSourcePropType | undefined; size: number }) {
  const px = scaleOnce(size);
  if (!source) return <View style={{ width: px, height: px }} />;
  return <AppImage source={source} style={{ width: px, height: px }} contentFit="contain" />;
}

/** Pick: a cream card with the player's profile art and name. */
function PairCard({ player, avatar }: { player: Player; avatar: ImageSourcePropType | undefined }) {
  return (
    <View style={pairStyles.card}>
      <ProfileArt source={avatar} size={110} />
      <CustomText
        variant="h4-headline"
        textColor={INK}
        style={pairStyles.name}
        numberOfLines={1}
      >
        {player.name}
      </CustomText>
    </View>
  );
}

const pairStyles = createScaledStyles({
  card: {
    width: "45%",
    alignItems: "center",
    gap: 8,
    paddingVertical: 16,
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
  name: { textAlign: "center" },
});

const RESULTS_BG_URI =
  "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/9f825a2a-5bf9-4f27-ae1d-8ca5de20f3d5-bg-results3.webp";

function ResultsBackground() {
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "#0a0a0a" }]} />
      <AppImage
        source={{ uri: RESULTS_BG_URI }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
      />
      <BlurView
        intensity={20}
        tint="dark"
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <ResultsAmbience />
    </View>
  );
}

/** Landscape iPad only: a ref-able wrapper so the auto-scroll knows the pane offset. */
function RightPane({
  paneRef,
  on,
  children,
}: {
  paneRef: React.MutableRefObject<ViewInstance | null>;
  on: boolean;
  children: React.ReactNode;
}) {
  if (!on) return <>{children}</>;
  return (
    <View ref={paneRef} collapsable={false}>
      {children}
    </View>
  );
}

const ResultsScreen = () => {
  const navigation = useNavigation<Nav>();
  const queryClient = useQueryClient();
  usePreventBack();
  const { t } = useTranslation();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { sz } = useScale();
  const isTablet = Math.min(screenW, screenH) >= 768;
  /** Landscape iPad: one column like portrait; question and answers capped and centred. */
  const isLandscapeTablet = isTablet && screenW > screenH;

  /* ── Store selectors ────────────────────────────────────────────────────── */
  const players = useGameStore((s) => s.players);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const heroes = useHeroesStore((s) => s.heroes);
  const questionType = useGameStore((s) => s.questionType);
  const answers = useGameStore((s) => s.answers);
  const baseQuestionId = useGameStore((s) => s.currentBaseQuestionId);
  const gameQuestions = useGameStore((s) => s.gameQuestions);
  const isBonusRound = useGameStore((s) => s.isBonusRound);
  const round = useGameStore((s) => s.round);
  const mode = useGameStore((s) => s.mode) as GameMode;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  /** Party mode: the "Start" button under the timer intro is waiting for a tap. */
  const [timerStartVisible, setTimerStartVisible] = useState(false);
  // First-game guide: shown once the clock has started. Party: the clock is
  // paused while it is open. Online: the room's clock keeps running (it is
  // the host's, the same on every phone).
  const guidePlateRef = useRef<ViewInstance>(null);
  const guideAnswersRef = useRef<ViewInstance>(null);
  /** What the guides blur on Android (iOS blurs what is behind them anyway). */
  const guideBlurRef = useRef<ViewInstance>(null);
  // Bonus round: players only find out here. Once the clock has started, a
  // short guide lights the hidden question and the answers (same pause rules).
  const [bonusCoachDone, setBonusCoachDone] = useState(false);
  const beginCountdownRef = useRef<(() => void) | null>(null);
  const confirmTimerStart = () => {
    const begin = beginCountdownRef.current;
    if (!begin) return;
    beginCountdownRef.current = null;
    setTimerStartVisible(false);
    begin();
  };
  const activeRoundNumber = (round ?? 0) + 1;
  const preVotePhase = mpPhasePreVote(activeRoundNumber);
  const [waitingPreVoteSync, setWaitingPreVoteSync] = useState(false);
  const discussionSeconds = useGameStore(
    (s) => s.gameSettings.discussionSeconds,
  );
  useSyncHeroesStore();

  const [secondsLeft, setSecondsLeft] = useState(discussionSeconds);
  const [skipVoteByPlayer, setSkipVoteByPlayer] = useState<
    Record<string, boolean>
  >({});

  /* ── Phase & sequence control ───────────────────────────────────────────── */
  const [phase, setPhase] = useState<ScreenPhase>("answers");
  const guide = useFirstGameGuide("results", phase === "running");
  const bonusCoachVisible = isBonusRound && !bonusCoachDone && phase === "running";
  const phaseRef = useRef<ScreenPhase>("answers");
  const seqRunRef = useRef(false);
  const mountedRef = useRef(true);
  const scrollRef = useRef<ScrollViewInstance>(null);

  /* ── Timer management ───────────────────────────────────────────────────── */
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerFinishTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const tensionStartedRef = useRef(false);
  const hasFinishedRef = useRef(false);
  const sentReadyRef = useRef(false);
  const timerActiveRef = useRef(false);
  const secondsLeftRef = useRef(discussionSeconds);
  const finalizeDiscussionRef = useRef<() => void>(() => {});

  /* ── Per-answer layout Y capture (for scroll-to-reveal) ─────────────────── */
  const answerLayouts = useRef<Record<number, number>>({});
  /** Landscape iPad: the right pane; answer y values are relative to it. */
  const rightPaneRef = useRef<ViewInstance | null>(null);

  /* ── Answer pop animations ──────────────────────────────────────────────── */
  const ansOpacity = useRef(
    Array.from({ length: MAX_ANS }, () => new Animated.Value(0)),
  ).current;
  const ansScale = useRef(
    Array.from({ length: MAX_ANS }, () => new Animated.Value(0.3)),
  ).current;
  const ansSlide = useRef(
    Array.from({ length: MAX_ANS }, () => new Animated.Value(60)),
  ).current;
  const ansShake = useRef(
    Array.from({ length: MAX_ANS }, () => new Animated.Value(0)),
  ).current;

  /* ── Title animations (same as QuestionScreen: scale 40→1, shake) ────────── */
  const titleOp = useRef(new Animated.Value(0)).current;
  // Starts at 40 (like QuestionScreen's plateScale) — creates the "stamp drop" feel
  const titleSc = useRef(new Animated.Value(40)).current;
  const titleShake = useRef(new Animated.Value(0)).current;

  /* ── Timer intro overlay animations ────────────────────────────────────── */
  const timerIntroOp = useRef(new Animated.Value(0)).current;
  const timerBigScale = useRef(new Animated.Value(0.2)).current;
  const timerPulse = useRef(new Animated.Value(1)).current;
  const timerIntroTextOp = useRef(new Animated.Value(0)).current;
  const timerDropY = useRef(new Animated.Value(0)).current;

  /* ── Normal timer appear animations ────────────────────────────────────── */
  const timerNormalOp = useRef(new Animated.Value(0)).current;
  const timerNormalY = useRef(new Animated.Value(40)).current;

  /* ── Press-feedback scale for the normal timer ──────────────────────────── */
  const scaleAnim = useRef(new Animated.Value(1)).current;

  /* ── Tension pulse (last 20 s) ───────────────────────────────────────────── */
  const tensionPulse = useRef(new Animated.Value(0)).current;
  const tensionPulseLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  const tensionPulseSpeedRef = useRef<"slow" | "fast" | null>(null);

  /* ── Exit transition overlay ─────────────────────────────────────────────── */
  const exitFlashOp = useRef(new Animated.Value(0)).current;
  const exitOverlayOp = useRef(new Animated.Value(0)).current;

  /* ── Timer intro size: larger to really fill the screen ─────────────────── */
  const timerIntroSize = Math.min(screenW * 0.88, sz(320));

  const discussionSessionKey = useMemo(
    () => `${baseQuestionId ?? ""}-${round ?? 0}`,
    [baseQuestionId, round],
  );

  /* ── Reset all animation values ─────────────────────────────────────────── */
  const resetAnims = useCallback(() => {
    for (let i = 0; i < MAX_ANS; i++) {
      ansOpacity[i].setValue(0);
      ansScale[i].setValue(0.3);
      ansSlide[i].setValue(60);
      ansShake[i].setValue(0);
    }
    titleOp.setValue(0);
    titleSc.setValue(40); // start huge — same starting value as QuestionScreen
    titleShake.setValue(0);
    timerIntroOp.setValue(0);
    timerBigScale.setValue(0.2);
    timerPulse.setValue(1);
    timerIntroTextOp.setValue(0);
    timerDropY.setValue(0);
    timerNormalOp.setValue(0);
    timerNormalY.setValue(40);
    exitFlashOp.setValue(0);
    exitOverlayOp.setValue(0);
    answerLayouts.current = {};
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── DATA HELPERS ────────────────────────────────────────────────────────── */

  const getAvatar = (player: Player): ImageSourcePropType | undefined => {
    if (!player.characterId) return undefined;
    return resolvePlayerHero(heroes, player)?.profileImage;
  };

  const baseQuestion: IQuestion | null = useMemo(() => {
    if (!baseQuestionId || !gameQuestions.length) return null;
    return gameQuestions.find((q) => q.id === baseQuestionId) ?? null;
  }, [baseQuestionId, gameQuestions]);

  const votePairs = useMemo(() => {
    if (questionType !== "pick") return [];
    return Object.entries(answers)
      .map(([voterId, targetId]) => {
        const voter = players.find((p) => p.id === voterId);
        const target = players.find((p) => p.id === targetId);
        if (!voter || !target) return null;
        return { voter, target };
      })
      .filter(Boolean) as { voter: Player; target: Player }[];
  }, [answers, players, questionType]);

  const answerEntries = useMemo(() => {
    if (
      questionType !== "rate" &&
      questionType !== "number" &&
      questionType !== "input"
    ) {
      return [];
    }
    return players
      .map((player) => {
        const answer = answers[player.id];
        if (answer == null || answer === "") return null;
        return { player, answer: answer.trim() };
      })
      .filter(Boolean) as { player: Player; answer: string }[];
  }, [answers, players, questionType]);

  /** Rate / number: the mean of the numeric answers (null when none parse). */
  const average = useMemo(() => {
    if (questionType !== "rate" && questionType !== "number") return null;
    const nums = answerEntries
      .map(({ answer }) => Number(answer.replace(",", ".")))
      .filter((n) => Number.isFinite(n));
    if (!nums.length) return null;
    return nums.reduce((sum, n) => sum + n, 0) / nums.length;
  }, [answerEntries, questionType]);
  /** The average card is the first animated slot when it is shown. */
  const averageSlots = average != null ? 1 : 0;

  const totalAnswerItems = useMemo(() => {
    if (questionType === "pick") return votePairs.length;
    if (questionType === "rate" || questionType === "number")
      return answerEntries.length + averageSlots;
    if (questionType === "input") return answerEntries.length;
    return 0;
  }, [questionType, votePairs.length, answerEntries.length, averageSlots]);

  /* ── TIMER LOGIC ─────────────────────────────────────────────────────────── */

  const runExitTransition = useCallback(
    (onDone: () => void) => {
      AudioManager.playHeroPickerEnd();
      exitFlashOp.setValue(0);
      exitOverlayOp.setValue(0);
      Animated.sequence([
        // 1. Warm flash punches in fast
        Animated.timing(exitFlashOp, {
          toValue: 0.88,
          duration: 100,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        // 2. Flash fades while black overlay sweeps in
        Animated.parallel([
          Animated.timing(exitFlashOp, {
            toValue: 0,
            duration: 320,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(exitOverlayOp, {
            toValue: 1,
            duration: 380,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]).start(({ finished }) => {
        if (finished) onDone();
      });
    },
    [exitFlashOp, exitOverlayOp],
  );

  const navigateToVote = useCallback(() => {
    if (mode === "ONLINE") {
      const voterIndex = getOnlinePlayerIndex(players, onlinePlayerId);
      navigation.replace("Vote", { voterIndex });
    } else {
      // Local / party mode: always pass device to first voter before they see the vote screen
      navigation.replace("VoteNow", { voterIndex: 0 });
    }
  }, [mode, navigation, players, onlinePlayerId]);

  const finalizeDiscussion = useCallback(() => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;
    timerActiveRef.current = false;
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (timerFinishTimeoutRef.current) {
      clearTimeout(timerFinishTimeoutRef.current);
      timerFinishTimeoutRef.current = null;
    }
    // The gameplay music, if it is still playing, carries on into the vote.
    void AudioManager.stopTensionLoop();
    {
      // Analytics only: skipped = ended with time left on the clock.
      const st = useGameStore.getState();
      const runId = getAnalyticsGameId(st);
      const left = Math.max(0, secondsLeftRef.current);
      const total = st.gameSettings.discussionSeconds;
      if (runId) {
        recordDiscussionEnded(runId, (st.round || 0) + 1, {
          skipped: left > 0,
          usedSec: Math.min(total, Math.max(0, total - left)),
        });
      }
    }
    setSecondsLeft(0);

    if (mode === "ONLINE") {
      runExitTransition(() => {
        if (!sentReadyRef.current) {
          sentReadyRef.current = true;
          setWaitingPreVoteSync(true);
          sendPlayerReady(preVotePhase);
        }
      });
    } else {
      runExitTransition(navigateToVote);
    }
  }, [mode, preVotePhase, navigateToVote, runExitTransition]);

  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
  }, [secondsLeft]);

  useEffect(() => {
    finalizeDiscussionRef.current = finalizeDiscussion;
  }, [finalizeDiscussion]);

  useEffect(() => () => {
    void AudioManager.stopTensionLoop();
  }, []);

  useMultiplayerPhaseGate({
    enabled: mode === "ONLINE" && waitingPreVoteSync,
    phase: preVotePhase,
    onReady: () => {
      setWaitingPreVoteSync(false);
      navigateToVote();
    },
  });

  const skipPressedCount = useMemo(
    () => Object.keys(skipVoteByPlayer).length,
    [skipVoteByPlayer],
  );

  useEffect(() => {
    if (secondsLeft !== 0) return;
    if (hasFinishedRef.current) return;
    finalizeDiscussion();
  }, [secondsLeft, finalizeDiscussion]);

  useEffect(() => {
    if (mode !== "ONLINE") return;
    if (players.length === 0) return;
    if (skipPressedCount < players.length) return;
    if (hasFinishedRef.current) return;
    finalizeDiscussion();
  }, [mode, players.length, skipPressedCount, finalizeDiscussion]);

  /* Tension music when ≤20 s remain. */
  useEffect(() => {
    if (secondsLeft > 20 || secondsLeft <= 0) return;
    if (tensionStartedRef.current) return;
    tensionStartedRef.current = true;
    void AudioManager.stopBackground();
    void AudioManager.playTensionLoop();
  }, [secondsLeft]);

  /* Tension pulse animation — starts when music kicks in, stops at 0.
     Last 10 s: 2× faster (300 ms half-cycle instead of 600 ms). */
  useEffect(() => {
    const shouldPulse = secondsLeft > 0 && secondsLeft <= 20;
    const neededSpeed = secondsLeft <= 10 ? "fast" : "slow";

    if (shouldPulse) {
      if (tensionPulseSpeedRef.current !== neededSpeed) {
        tensionPulseLoopRef.current?.stop();
        tensionPulseLoopRef.current = null;
        tensionPulseSpeedRef.current = neededSpeed;
        tensionPulse.setValue(0);
        const dur = neededSpeed === "fast" ? 300 : 600;
        const loop = Animated.loop(
          Animated.sequence([
            Animated.timing(tensionPulse, {
              toValue: 1,
              duration: dur,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(tensionPulse, {
              toValue: 0,
              duration: dur,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        );
        tensionPulseLoopRef.current = loop;
        loop.start();
      }
    } else if (!shouldPulse && tensionPulseLoopRef.current) {
      tensionPulseLoopRef.current.stop();
      tensionPulseLoopRef.current = null;
      tensionPulseSpeedRef.current = null;
      tensionPulse.setValue(0);
    }
  }, [secondsLeft, tensionPulse]);

  /* Invalidate character queries for answer types. */
  useEffect(() => {
    if (
      questionType === "rate" ||
      questionType === "number" ||
      questionType === "input"
    ) {
      queryClient.invalidateQueries({ queryKey: queryKeys.characters });
    }
  }, [questionType, queryClient]);

  /* ── ONLINE RELAY ─────────────────────────────────────────────────────────── */

  useEffect(() => {
    if (mode !== "ONLINE") return;
    const unsub = subscribeMultiplayerRelay((raw) => {
      const d = raw as {
        type?: string;
        fromPlayerId?: string;
        text?: string;
        ts?: number;
      };
      if (d.type === DISCUSSION_SKIP_VOTE_MESSAGE_TYPE) {
        const pid =
          typeof d.fromPlayerId === "string"
            ? d.fromPlayerId
            : typeof (d as { playerId?: string }).playerId === "string"
              ? (d as { playerId: string }).playerId
              : null;
        if (pid) setSkipVoteByPlayer((prev) => ({ ...prev, [pid]: true }));
        return;
      }
    });
    return () => unsub();
  }, [mode]);

  /* ── FOCUS EFFECT: stop previous audio + reset everything on focus ─────────── */

  useFocusEffect(
    useCallback(() => {
      mountedRef.current = true;

      // Same music as the question screens: it carries on if it is already
      // playing. Only the last 20 seconds replace it (with the tension loop).
      void AudioManager.playBackgroundGame();
      void AudioManager.stopTensionLoop();

      hasFinishedRef.current = false;
      sentReadyRef.current = false;
      tensionStartedRef.current = false;
      timerActiveRef.current = false;
      seqRunRef.current = false;

      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      if (timerFinishTimeoutRef.current) {
        clearTimeout(timerFinishTimeoutRef.current);
        timerFinishTimeoutRef.current = null;
      }

      setSecondsLeft(discussionSeconds);
      secondsLeftRef.current = discussionSeconds;
      setSkipVoteByPlayer({});
      phaseRef.current = "answers";
      setPhase("answers");
      resetAnims();

      return () => {
        mountedRef.current = false;
        timerActiveRef.current = false;
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
        if (timerFinishTimeoutRef.current) {
          clearTimeout(timerFinishTimeoutRef.current);
          timerFinishTimeoutRef.current = null;
        }
      };
    }, [discussionSessionKey, discussionSeconds, resetAnims]),
  );

  /* Cleanup tension on unmount */
  useEffect(() => {
    return () => {
      void AudioManager.stopTensionLoop();
    };
  }, []);

  /* ── ANIMATION SEQUENCE ───────────────────────────────────────────────────── */

  const totalRef = useRef(0);
  totalRef.current = totalAnswerItems;

  useEffect(() => {
    if (phase !== "answers") return;
    if (seqRunRef.current) return;
    seqRunRef.current = true;

    const safe = (fn: () => void) => {
      if (mountedRef.current) fn();
    };

    /* ── Phase 3: Timer intro ──────────────────────────────────────────────── */
    const runTimerIntro = () => {
      safe(() => {
        phaseRef.current = "timer_intro";
        setPhase("timer_intro");
      });

      // ── Helper: start the drop → spring-in → begin regular countdown ──────
      const startDrop = () => {
        // Start the countdown immediately when the drop begins — do NOT wait
        // for the spring animation to settle (it can take 15+ seconds with high
        // bounciness, delaying the interval and causing the backup timeout to
        // fire at the wrong time).
        timerActiveRef.current = true;
        if (timerFinishTimeoutRef.current) {
          clearTimeout(timerFinishTimeoutRef.current);
        }
        timerFinishTimeoutRef.current = setTimeout(
          () => finalizeDiscussionRef.current(),
          Math.max(1, secondsLeftRef.current) * 1000 + 5000,
        );
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
        }
        timerIntervalRef.current = setInterval(() => {
          setSecondsLeft((s) => {
            if (!timerActiveRef.current) return s;
            const next = s <= 0 ? 0 : s - 1;
            secondsLeftRef.current = next;
            if (next === 0) {
              setTimeout(() => finalizeDiscussionRef.current(), 0);
            }
            return next;
          });
        }, 1000);

        Animated.parallel([
          Animated.timing(timerBigScale, {
            toValue: 0,
            duration: 340,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(timerDropY, {
            toValue: screenH * 0.38,
            duration: 340,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(timerIntroTextOp, {
            toValue: 0,
            duration: 160,
            useNativeDriver: true,
          }),
          Animated.timing(timerIntroOp, {
            toValue: 0,
            duration: 340,
            delay: 80,
            useNativeDriver: true,
          }),
        ]).start(() => {
          // Normal timer springs into place — timer is already counting by now.
          Animated.parallel([
            Animated.timing(timerNormalOp, {
              toValue: 1,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.spring(timerNormalY, {
              toValue: 0,
              speed: 22,
              bounciness: 8,
              useNativeDriver: true,
            } as Parameters<typeof Animated.spring>[1]),
          ]).start(() => {
            safe(() => {
              phaseRef.current = "running";
              setPhase("running");
            });
          });
        });
      };

      // Fade in dark overlay + spring-scale the large timer in.
      // The timer displays the full initial value the entire time it's big.
      Animated.parallel([
        Animated.timing(timerIntroOp, {
          toValue: 1,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.spring(timerBigScale, {
          toValue: 1,
          speed: 22,
          bounciness: 8,
          useNativeDriver: true,
        } as Parameters<typeof Animated.spring>[1]),
      ]).start(() => {
        // Fade in the "about to start" banner
        Animated.timing(timerIntroTextOp, {
          toValue: 1,
          duration: 140,
          useNativeDriver: true,
        }).start(() => {
          // The pulses and the countdown itself.
          const beginCountdown = () => {
            // 2 quick pulses — timer still shows initial value (e.g. 120)
            Animated.sequence([
              Animated.timing(timerPulse, {
                toValue: 1.14,
                duration: 110,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
              }),
              Animated.timing(timerPulse, {
                toValue: 1,
                duration: 110,
                easing: Easing.in(Easing.quad),
                useNativeDriver: true,
              }),
              Animated.timing(timerPulse, {
                toValue: 1.1,
                duration: 110,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
              }),
              Animated.timing(timerPulse, {
                toValue: 1,
                duration: 110,
                easing: Easing.in(Easing.quad),
                useNativeDriver: true,
              }),
            ]).start(() => {
              setSecondsLeft((s) => {
                const next = Math.max(0, s - 1);
                secondsLeftRef.current = next;
                if (next === 0) {
                  setTimeout(() => finalizeDiscussionRef.current(), 0);
                }
                return next;
              });

              setTimeout(() => safe(startDrop), 160);
            });
          };

          // Party mode: the table decides when the clock starts, with a button.
          // Online keeps starting by itself so every device counts together.
          if (modeRef.current === "ONLINE") {
            beginCountdown();
          } else {
            beginCountdownRef.current = beginCountdown;
            safe(() => setTimerStartVisible(true));
          }
        });
      });
    };

    /* ── Phase 2: Title reveal (same animation as QuestionScreen) ─────────── */
    const runTitleReveal = () => {
      safe(() => {
        phaseRef.current = "title";
        setPhase("title");
      });

      scrollRef.current?.scrollTo({ y: 0, animated: true });

      setTimeout(() => {
        AudioManager.playRevealTitleSplash();

        // Identical to QuestionScreen: scale from 40 → 1 with back easing, then screen shake
        Animated.sequence([
          Animated.parallel([
            Animated.timing(titleSc, {
              toValue: 1,
              duration: 300,
              easing: Easing.out(Easing.back(3)),
              useNativeDriver: true,
            }),
            Animated.timing(titleOp, {
              toValue: 1,
              duration: 160,
              useNativeDriver: true,
            }),
          ]),
          // Screen shake on landing
          Animated.sequence([
            Animated.timing(titleShake, {
              toValue: 1,
              duration: 50,
              useNativeDriver: true,
            }),
            Animated.timing(titleShake, {
              toValue: -1,
              duration: 50,
              useNativeDriver: true,
            }),
            Animated.timing(titleShake, {
              toValue: 1,
              duration: 50,
              useNativeDriver: true,
            }),
            Animated.timing(titleShake, {
              toValue: 0,
              duration: 50,
              useNativeDriver: true,
            }),
          ]),
        ]).start(() => {
          setTimeout(() => safe(runTimerIntro), 450);
        });
      }, 350);
    };

    /* ── Phase 1: Answers pop one by one ─────────────────────────────────── */
    const total = totalRef.current;

    const showAnswer = (i: number) => {
      if (i >= total) {
        setTimeout(() => safe(runTitleReveal), 500);
        return;
      }

      AudioManager.playAnswerPop();

      // Scroll so this answer card is in view as it pops in
      const layoutY = answerLayouts.current[i];
      if (layoutY !== undefined) {
        const pane = rightPaneRef.current;
        // measureLayout needs a native component ref (not a node handle): the
        // scroll view's inner content view.
        const inner = (scrollRef.current as any)?.getInnerViewRef?.();
        const scrollToAnswer = (offset: number) =>
          scrollRef.current?.scrollTo({
            y: Math.max(0, offset + layoutY - 80),
            animated: true,
          });
        if (pane && inner) {
          // Two-pane (landscape iPad): the answers sit in the right pane, so add
          // the pane's own offset inside the scroll content.
          try {
            pane.measureLayout(
              inner,
              (_x, paneY) => scrollToAnswer(paneY),
              () => scrollToAnswer(0),
            );
          } catch {
            scrollToAnswer(0);
          }
        } else {
          scrollRef.current?.scrollTo({
            y: Math.max(0, layoutY - 80),
            animated: true,
          });
        }
      }

      // Pop: scale overshoot (QuestionScreen-style stamp) + fade + slide up
      Animated.parallel([
        Animated.timing(ansOpacity[i], {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(ansScale[i], {
            toValue: 1.18,
            duration: 200,
            easing: Easing.out(Easing.back(2)),
            useNativeDriver: true,
          }),
          Animated.timing(ansScale[i], {
            toValue: 1,
            duration: 150,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(ansSlide[i], {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(() => {
        // Shake on landing
        Animated.sequence([
          Animated.timing(ansShake[i], {
            toValue: 9,
            duration: 55,
            useNativeDriver: true,
          }),
          Animated.timing(ansShake[i], {
            toValue: -9,
            duration: 55,
            useNativeDriver: true,
          }),
          Animated.timing(ansShake[i], {
            toValue: 6,
            duration: 55,
            useNativeDriver: true,
          }),
          Animated.timing(ansShake[i], {
            toValue: -6,
            duration: 55,
            useNativeDriver: true,
          }),
          Animated.timing(ansShake[i], {
            toValue: 3,
            duration: 55,
            useNativeDriver: true,
          }),
          Animated.timing(ansShake[i], {
            toValue: 0,
            duration: 55,
            useNativeDriver: true,
          }),
        ]).start(() => {
          setTimeout(() => safe(() => showAnswer(i + 1)), 300);
        });
      });
    };

    if (total === 0) {
      setTimeout(() => safe(runTitleReveal), 280);
    } else {
      setTimeout(() => showAnswer(0), 200);
    }
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── TIMER PRESS HANDLERS ─────────────────────────────────────────────── */

  const formattedTime = secondsLeft.toString();

  const handleTimerPress = () => {
    if (hasFinishedRef.current) return;
    if (mode === "ONLINE") {
      if (!onlinePlayerId) return;
      if (skipVoteByPlayer[onlinePlayerId]) return;
      setSkipVoteByPlayer((p) => ({ ...p, [onlinePlayerId]: true }));
      sendMultiplayerRelay({
        type: DISCUSSION_SKIP_VOTE_MESSAGE_TYPE,
        playerId: onlinePlayerId,
      });
      return;
    }
    finalizeDiscussion();
  };

  /* Pass & play: the timer is skipped by holding it until it fills up. */
  const skipHold = useRef(new Animated.Value(0)).current;

  const startSkipHold = () => {
    scaleUp();
    if (mode === "ONLINE" || hasFinishedRef.current) return;
    Animated.timing(skipHold, {
      toValue: 1,
      duration: TIMER_HOLD_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) handleTimerPress();
    });
  };

  const endSkipHold = () => {
    scaleDown();
    if (mode === "ONLINE") return;
    Animated.timing(skipHold, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  };

  const scaleUp = () => {
    Animated.spring(scaleAnim, {
      toValue: 1.1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start();
  };

  const scaleDown = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start();
  };

  /* ── Per-answer animated wrapper style ────────────────────────────────── */

  const answerItemStyle = (i: number) => ({
    opacity: ansOpacity[i],
    transform: [
      { scale: ansScale[i] },
      { translateY: ansSlide[i] },
      {
        rotate: ansShake[i].interpolate({
          inputRange: [-10, 10],
          outputRange: ["-10deg", "10deg"],
        }),
      },
    ],
  });

  /* ── Tension pulse interpolations ──────────────────────────────────────── */
  const tensionScale = tensionPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.08],
  });
  const tensionGlowOpacity = tensionPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.75],
  });

  /* ── RENDER ────────────────────────────────────────────────────────────── */

  // Party: the discussion clock stands still while a guide is open.
  const coachOpen = guide.visible || bonusCoachVisible;
  const pausedByCoachRef = useRef(false);
  useEffect(() => {
    if (mode === "ONLINE") return;
    if (coachOpen && timerActiveRef.current) {
      pausedByCoachRef.current = true;
      timerActiveRef.current = false;
      if (timerFinishTimeoutRef.current) {
        clearTimeout(timerFinishTimeoutRef.current);
        timerFinishTimeoutRef.current = null;
      }
      return;
    }
    if (!coachOpen && pausedByCoachRef.current) {
      pausedByCoachRef.current = false;
      timerActiveRef.current = true;
      // The safety net that ends the discussion, from the seconds still left.
      timerFinishTimeoutRef.current = setTimeout(
        () => finalizeDiscussionRef.current(),
        Math.max(1, secondsLeftRef.current) * 1000 + 5000,
      );
    }
  }, [coachOpen, mode]);

  // The guide starts at the top, so the question plate is on screen.
  useEffect(() => {
    if (guide.visible) scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [guide.visible]);

  return (
    <View style={{ flex: 1 }}>
    <BlurTargetView ref={guideBlurRef} style={{ flex: 1 }}>
    <FullBleedStack
      rootStyle={{ flex: 1, backgroundColor: "#0a0a0a" }}
      backdrop={<ResultsBackground />}
    >
      <SafeAreaView
        className="flex-1"
        style={{ backgroundColor: "transparent" }}
        edges={["right", "left"]}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{
            paddingVertical: 96,
            paddingBottom: 140,
            // Tablets: room for the timer that hangs below the question plate.
            gap: isTablet ? sz(84) : 32,
            alignItems: isTablet ? "center" : undefined,
          }}
        >
          <TabletSplit
            enabled={false}
            left={
          <>
          {/* ── QUESTION HEADER — animates in during "title" phase ─────────── */}
          <Animated.View
            style={[
              { paddingHorizontal: 24 },
              isTablet && { width: "100%" },
              isLandscapeTablet && { maxWidth: sz(640), alignSelf: "center" },
              {
                opacity: titleOp,
                transform: [
                  { scale: titleSc },
                  {
                    translateX: titleShake.interpolate({
                      inputRange: [-1, 1],
                      outputRange: [-8, 8],
                    }),
                  },
                ],
              },
            ]}
          >
            <View ref={guidePlateRef} style={styles.plateWrap}>
            <View style={styles.namePlateShadow}>
              <ImageBackground
                source={backgrounds.bg005}
                resizeMode="stretch"
                imageStyle={{ borderRadius: 18 }}
                style={styles.namePlate}
              >
                {isBonusRound ? (
                  <>
                    <CustomText
                      variant="p"
                      className="text-center"
                      textColor="#762a05"
                      sizeDelta={2}
                      style={{ fontFamily: "Onest-SemiBold" }}
                    >
                      {t("bonus_round_title")}
                    </CustomText>
                    <View style={styles.nameDivider} />
                    {/* The question is not shown: a locked icon over two placeholder lines. */}
                    <View
                      style={styles.bonusHidden}
                      accessible
                      accessibilityLabel={t("bonus_intro_hidden_title")}
                    >
                      <View style={styles.bonusLock}>
                        <Ionicons name="eye-off" size={18} color="#FFF4D6" />
                      </View>
                      <View style={[styles.bonusBar, { width: "86%" }]} />
                      <View style={[styles.bonusBar, { width: "58%" }]} />
                    </View>
                    <View style={styles.nameDivider} />
                    <CustomText
                      variant="p-small"
                      className="text-center max-w-[60%]"
                      textColor="#762a05"
                      sizeDelta={2}
                      style={{ fontFamily: "Onest-SemiBold" }}
                    >
                      {t("results_who_voted_whom")}
                    </CustomText>
                    <CustomText
                      variant="p-xsmall"
                      className="text-center max-w-[50%]"
                      textColor="#762a05"
                      sizeDelta={2}
                      style={{ fontFamily: "Onest-SemiBold" }}
                    >
                      {t(
                        mode === "ONLINE"
                          ? "results_click_timer_skip"
                          : "results_hold_timer_skip",
                      )}
                    </CustomText>
                  </>
                ) : (
                  <>
                    <CustomText
                      variant="p"
                      className="text-center"
                      textColor="#762a05"
                      sizeDelta={2}
                      style={{ fontFamily: "Onest-SemiBold" }}
                    >
                      {t("results_the_question_is")}
                    </CustomText>
                    <View style={styles.nameDivider} />
                    <CustomText
                      variant="h5"
                      className="text-center"
                      textColor="#592410"
                      allowWrap
                      sizeDelta={isTablet ? 20 : 10}
                      style={{ fontFamily: "SofiaSansExtraCondensed-SemiBold" }}
                    >
                      {baseQuestion?.text}
                    </CustomText>
                    <View style={styles.nameDivider} />
                    <CustomText
                      variant="p-small"
                      className="text-center max-w-[60%]"
                      textColor="#762a05"
                      sizeDelta={2}
                      style={{ fontFamily: "Onest-SemiBold" }}
                    >
                      {t("results_who_not_answering")}
                    </CustomText>
                    <CustomText
                      variant="p-xsmall"
                      className="text-center max-w-[50%]"
                      textColor="#762a05"
                      sizeDelta={2}
                      style={{ fontFamily: "Onest-SemiBold" }}
                    >
                      {t(
                        mode === "ONLINE"
                          ? "results_click_timer_skip"
                          : "results_hold_timer_skip",
                      )}
                    </CustomText>
                  </>
                )}
              </ImageBackground>
            </View>
            <View style={styles.resultsBadge} pointerEvents="none">
              <Ionicons name="stats-chart" size={sz(15)} color={ACCENT} />
              <CustomText variant="p-small" textColor="#762a05" style={styles.bold}>
                {t("results_badge")}
              </CustomText>
            </View>
            </View>

            {/* Normal timer — springs in after timer_intro overlay exits */}
            <Animated.View
              style={[
                styles.timerWrapper,
                {
                  opacity: timerNormalOp,
                  transform: [{ translateY: timerNormalY }],
                },
              ]}
            >
              <Pressable
                onPressIn={startSkipHold}
                onPressOut={endSkipHold}
                onPress={mode === "ONLINE" ? handleTimerPress : undefined}
              >
                <Animated.View
                  style={{
                    transform: [{ scale: scaleAnim }, { scale: tensionScale }],
                  }}
                >
                  <View style={styles.timerContainer}>
                    {/* Outset red glow ring */}
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.timerGlowOutset,
                        { opacity: tensionGlowOpacity },
                      ]}
                    />
                    <AppImage
                      source={{ uri: DISCUSSION_COUNTDOWN_FRAME_URI }}
                      contentFit="contain"
                      style={styles.timerImage}
                    />
                    {/* Inset red overlay */}
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.timerGlowInset,
                        { opacity: tensionGlowOpacity },
                      ]}
                    />
                    {mode !== "ONLINE" && (
                      <View style={styles.timerHoldClip} pointerEvents="none">
                        <Animated.View
                          style={[
                            styles.timerHoldFill,
                            {
                              transform: [
                                {
                                  translateY: skipHold.interpolate({
                                    inputRange: [0, 1],
                                    // Same scale as the fill's (scaled) height,
                                    // so it hides completely at rest on tablets.
                                    outputRange: [scaleOnce(TIMER_HOLD_SIZE), 0],
                                  }),
                                },
                              ],
                            },
                          ]}
                        />
                      </View>
                    )}
                    <View style={styles.timerTextLayer} pointerEvents="none">
                      <CustomText
                        variant="h3-headline"
                        textColor="#592410"
                        style={styles.timerText}
                      >
                        {formattedTime}
                      </CustomText>
                    </View>
                  </View>
                </Animated.View>
              </Pressable>
            </Animated.View>

            {mode === "ONLINE" && players.length > 0 && (
              <Animated.View style={{ opacity: timerNormalOp }}>
                <CustomText
                  variant="p-xsmall"
                  className="text-center mt-3 px-4"
                  textColor="rgba(255,247,236,0.88)"
                >
                  {t("results_skip_online_progress", {
                    pressed: Math.min(skipPressedCount, players.length),
                    total: players.length,
                    remaining: Math.max(0, players.length - skipPressedCount),
                  })}
                </CustomText>
              </Animated.View>
            )}
          </Animated.View>
          </>
            }
            right={
          <RightPane paneRef={rightPaneRef} on={false}>
          {/* ── PICK: one card pair per vote (voter → target) ──────────────── */}
          {questionType === "pick" && (
            <View ref={guideAnswersRef} className="px-6" style={[
              styles.answersList,
              isTablet && { width: "100%" },
              isLandscapeTablet && styles.answersCentered,
            ]}>
              {votePairs.map(({ voter, target }, idx) => (
                <Animated.View
                  key={idx}
                  style={[answerItemStyle(idx)]}
                  onLayout={(e) => {
                    answerLayouts.current[idx] = e.nativeEvent.layout.y;
                  }}
                >
                  <View style={styles.pairRow}>
                    <PairCard player={voter} avatar={getAvatar(voter)} />
                    <AppImage
                      source={game_images.rightArrow}
                      style={styles.pairArrow}
                      contentFit="contain"
                    />
                    <PairCard player={target} avatar={getAvatar(target)} />
                  </View>
                </Animated.View>
              ))}
            </View>
          )}

          {/* ── RATE / NUMBER: the average first, then one row per player ──── */}
          {(questionType === "rate" || questionType === "number") && (
            <View ref={guideAnswersRef} className="px-6" style={[
              styles.answersList,
              isTablet && { width: "100%" },
              isLandscapeTablet && styles.answersCentered,
            ]}>
              {average != null && (
                <Animated.View
                  style={[answerItemStyle(0)]}
                  onLayout={(e) => {
                    answerLayouts.current[0] = e.nativeEvent.layout.y;
                  }}
                >
                  <ImageBackground
                    source={backgrounds.bg015}
                    resizeMode="cover"
                    imageStyle={{ borderRadius: 22 }}
                    style={styles.avgCard}
                  >
                    <CustomText variant="p-small" textColor={CREAM} style={styles.avgLabel}>
                      {t(questionType === "rate" ? "results_average_rating" : "results_average_answer").toUpperCase()}
                    </CustomText>
                    <View style={styles.avgRow}>
                      <Ionicons name="sparkles" size={sz(26)} color="#F0A020" />
                      <CustomText variant="h1" textColor="#ffffff" style={styles.avgValue}>
                        {formatAverage(average)}
                      </CustomText>
                      <Ionicons name="sparkles" size={sz(26)} color="#F0A020" />
                    </View>
                  </ImageBackground>
                </Animated.View>
              )}
              {answerEntries.map(({ player, answer }, idx) => {
                const slot = idx + averageSlots;
                return (
                  <Animated.View
                    key={player.id}
                    style={[answerItemStyle(slot)]}
                    onLayout={(e) => {
                      answerLayouts.current[slot] = e.nativeEvent.layout.y;
                    }}
                  >
                    <View style={styles.listRow}>
                      <ProfileArt source={getAvatar(player)} size={52} />
                      <CustomText
                        variant="h5"
                        textColor={INK}
                        style={styles.listName}
                        numberOfLines={1}
                      >
                        {player.name}
                      </CustomText>
                      <View style={styles.valuePill}>
                        <CustomText variant="h4-headline" textColor={INK} numberOfLines={1}>
                          {answer}
                        </CustomText>
                      </View>
                    </View>
                  </Animated.View>
                );
              })}
            </View>
          )}

          {/* ── INPUT: one card per player, profile art + answer bubble ───────── */}
          {questionType === "input" && (
            <View ref={guideAnswersRef} className="px-6" style={[
              styles.answersList,
              isTablet && { width: "100%" },
              isLandscapeTablet && styles.answersCentered,
            ]}>
              {answerEntries.map(({ player, answer }, idx) => (
                <Animated.View
                  key={player.id}
                  style={[answerItemStyle(idx)]}
                  onLayout={(e) => {
                    answerLayouts.current[idx] = e.nativeEvent.layout.y;
                  }}
                >
                  <View style={styles.inputCard}>
                    <ProfileArt source={getAvatar(player)} size={72} />
                    <View style={styles.inputBody}>
                      <CustomText variant="p" textColor={INK} style={styles.bold}>
                        {player.name}
                      </CustomText>
                      <View style={styles.bubble}>
                        <CustomText variant="h5" textColor={INK} allowWrap>
                          {answer}
                        </CustomText>
                      </View>
                    </View>
                  </View>
                </Animated.View>
              ))}
            </View>
          )}
          </RightPane>
            }
          />
        </ScrollView>

        {/* ── TIMER INTRO OVERLAY ──────────────────────────────────────────── */}
        <Animated.View
          style={[styles.timerIntroOverlay, { opacity: timerIntroOp }]}
          // Touchable only while the Start button is waiting for a tap.
          pointerEvents={timerStartVisible ? "auto" : "none"}
        >
          <View style={styles.timerIntroContent}>
            {/* Large pulsing timer */}
            <Animated.View style={{ transform: [{ translateY: timerDropY }] }}>
              <Animated.View style={{ transform: [{ scale: timerBigScale }] }}>
                <Animated.View style={{ transform: [{ scale: timerPulse }] }}>
                  <View
                    style={{
                      width: timerIntroSize,
                      height: timerIntroSize,
                    }}
                  >
                    <AppImage
                      source={{ uri: DISCUSSION_COUNTDOWN_FRAME_URI }}
                      contentFit="contain"
                      style={{
                        width: timerIntroSize,
                        height: timerIntroSize,
                      }}
                    />
                    <View
                      style={[
                        StyleSheet.absoluteFill,
                        styles.timerTextLayer,
                      ]}
                    >
                      <CustomText
                        variant="h3-headline"
                        textColor="#592410"
                        style={[
                          styles.timerText,
                          {
                            fontSize: timerIntroSize * 0.24,
                            marginTop: -(timerIntroSize * 0.06),
                          },
                        ]}
                      >
                        {formattedTime}
                      </CustomText>
                    </View>
                  </View>
                </Animated.View>
              </Animated.View>
            </Animated.View>

            {/* "Your time is about to start" — styled as a prominent banner */}
            <Animated.View
              style={[
                styles.timerIntroTextWrap,
                {
                  opacity: timerIntroTextOp,
                  transform: [{ scale: timerPulse }],
                },
              ]}
            >
              <View style={styles.timerIntroBanner}>
                <CamText variant="title" center>
                  {t("results_timer_title")}
                </CamText>
                <CamText variant="subtitle" center>
                  {t("results_timer_sub")}
                </CamText>
                {timerStartVisible && (
                  <CamButton
                    title={t("results_timer_start")}
                    style={styles.timerIntroButton}
                    onPress={confirmTimerStart}
                  />
                )}
              </View>
            </Animated.View>
          </View>
        </Animated.View>

        {/* ── OVERLAYS ─────────────────────────────────────────────────────── */}
        <OnlineWaitPlayersOverlay
          visible={mode === "ONLINE" && waitingPreVoteSync}
          variant="popup"
        />

        {/* ── EXIT TRANSITION OVERLAYS ─────────────────────────────────────── */}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: exitFlashOp, zIndex: 200, backgroundColor: "#fff4cf" }]}
        />
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: exitOverlayOp, zIndex: 201, backgroundColor: "#000" }]}
        />
      </SafeAreaView>
    </FullBleedStack>
    </BlurTargetView>
      {bonusCoachVisible && (
        <GameCoach
          blurTarget={guideBlurRef}
          steps={[
            { target: guidePlateRef, title: t("bonus_intro_hidden_title"), body: t("bonus_intro_hidden") },
            { target: guideAnswersRef, title: t("bonus_intro_votes_title"), body: t("bonus_intro_votes") },
            { title: t("bonus_intro_secret_title"), body: t("bonus_intro_secret") },
          ]}
          onDone={() => setBonusCoachDone(true)}
          onSkip={() => setBonusCoachDone(true)}
        />
      )}
      {guide.visible && (
        <GameCoach
          blurTarget={guideBlurRef}
          steps={[
            // Everyone looks at this one screen: say so first.
            {
              title: t("guide_results_all_title"),
              body: t(guide.online ? "guide_results_all_body_online" : "guide_results_all_body"),
            },
            { target: guidePlateRef, title: t("guide_results_title"), body: t("guide_results_body") },
            { target: guideAnswersRef, title: t("guide_answers_title"), body: t(guide.online ? "guide_answers_body_online" : "guide_answers_body") },
          ]}
          onDone={guide.done}
          onSkip={guide.skip}
        />
      )}
    </View>
  );
};

/* ── STYLES ───────────────────────────────────────────────────────────────── */

/** Timer face is 155 wide; the hold fill sits inside its frame. */
const TIMER_HOLD_INSET = 14;
const TIMER_HOLD_SIZE = 155 - TIMER_HOLD_INSET * 2;
const TIMER_HOLD_MS = 1100;

const styles = createScaledStyles({
  namePlateShadow: {
    shadowColor: "#fff",
    shadowOpacity: 1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 14,
  },
  namePlate: {
    borderRadius: 18,
    paddingHorizontal: 32,
    paddingVertical: 24,
    alignItems: "center",
    shadowColor: "#ffd800",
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
    marginVertical: 8,
    backgroundColor: "rgba(89,36,16,0.5)",
  },
  bonusHidden: { width: "100%", alignItems: "center", gap: 8, paddingVertical: 4 },
  bonusLock: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#762a05",
    marginBottom: 2,
  },
  bonusBar: { height: 14, borderRadius: 7, backgroundColor: "rgba(89,36,16,0.25)" },
  timerWrapper: {
    position: "absolute",
    bottom: -64,
    right: -12,
  },
  timerContainer: {
    width: 155,
    height: 155,
    position: "relative",
  },
  timerImage: {
    width: 155,
    height: 155,
  },
  timerGlowOutset: {
    position: "absolute",
    inset: -10,
    borderRadius: 999,
    backgroundColor: "rgba(220,30,30,0.55)",
    shadowColor: "#ff1a1a",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 18,
  },
  timerGlowInset: {
    position: "absolute",
    inset: 8,
    borderRadius: 999,
    backgroundColor: "rgba(200,0,0,0.22)",
  },
  timerTextLayer: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  timerText: {
    textAlign: "center",
    fontSize: 32,
    marginTop: -8,
    fontWeight: "900",
    fontFamily: "OpenSans-Bold",
  },
  /* ── Timer intro overlay ──────────────────────────────────────────────── */
  timerIntroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(4, 1, 16, 0.92)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  timerIntroContent: {
    alignItems: "center",
    gap: 32,
    paddingHorizontal: 24,
  },
  timerIntroTextWrap: {
    width: "100%",
    alignItems: "center",
  },
  // TikTok-style popup: dark card, plain text, one red button.
  timerIntroBanner: {
    alignSelf: "stretch",
    marginHorizontal: 24,
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderRadius: 16,
    backgroundColor: "#121212",
    gap: 8,
  },
  timerIntroButton: {
    marginTop: 8,
  },
  /* Hold-to-skip fill: rises inside the timer face (pass & play). */
  timerHoldClip: {
    position: "absolute",
    inset: TIMER_HOLD_INSET,
    borderRadius: 999,
    overflow: "hidden",
  },
  timerHoldFill: {
    width: "100%",
    height: TIMER_HOLD_SIZE,
    backgroundColor: "rgba(225,35,35,0.55)",
    borderTopWidth: 3,
    borderTopColor: "rgba(255,190,180,0.95)",
  },
  /* ── Answers (pick pairs, rate / number rows, input cards) ─────────────── */
  bold: { fontWeight: "800" },
  plateWrap: { paddingTop: 16 },
  resultsBadge: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: CREAM_DEEP,
    borderWidth: 1,
    borderColor: "rgba(160,110,60,0.45)",
  },
  answersList: { gap: 14 },
  // Landscape iPad: one answer per row, capped like the question plate, centred.
  answersCentered: { maxWidth: 640, alignSelf: "center" },
  pairRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pairArrow: {
    position: "absolute",
    left: "50%",
    marginLeft: -30,
    width: 60,
    height: 60,
    zIndex: 2,
  },
  avgCard: {
    borderRadius: 22,
    overflow: "hidden",
    paddingVertical: 16,
    alignItems: "center",
    gap: 2,
  },
  avgLabel: { letterSpacing: 3, fontWeight: "700" },
  avgRow: { flexDirection: "row", alignItems: "center", gap: 18 },
  avgValue: { fontSize: 64, lineHeight: 76, fontWeight: "900" },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: "rgba(255,244,214,0.94)",
  },
  listName: { flex: 1, fontWeight: "800" },
  valuePill: {
    minWidth: 64,
    maxWidth: "45%",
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
  inputBody: { flex: 1, gap: 6 },
  bubble: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: CREAM_DEEP,
  },
});

export default ResultsScreen;
