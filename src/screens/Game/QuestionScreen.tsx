// src/screens/Game/QuestionScreen.tsx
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
  Text,
  TextInput,
  Pressable,
  ImageBackground,
  StyleSheet,
  Animated,
  Easing,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
  useWindowDimensions,
} from "react-native";
import AppImage from "../../components/AppImage";
import { LinearGradient } from "expo-linear-gradient";
import FullBleedStack from "../../components/FullBleedStack";
import ImageBackgroundWithLoadGate from "../../components/ImageBackgroundWithLoadGate";
// Gesture Handler 3: the legacy ScrollView keeps `waitFor`, which lets the
// rating slider (legacy Gesture API) win over the scroll.
import { LegacyScrollView as ScrollView } from "react-native-gesture-handler";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";

import { backgrounds } from "../../../assets/backgrounds";
import CustomText from "../../components/common/CustomText";
import GameKeyboard from "../../components/game/GameKeyboard";
import CamText from "../../components/cam/CamText";
import CustomButton from "../../components/common/CustomButton";
// import RateFloatMenu from "../../components/RateFloatMenu";
import RatingSlider from "../../components/RatingSlider";
import CustomInput from "../../components/common/CustomInput";

import { Player, useGameStore } from "../../store/useGameStore";
import { IQuestion } from "../../types/question";
import { GameStackParamList } from "../../navigation/types";
import AudioManager from "../../utils/audioManager";
import { useHeroesStore } from "../../store/useHeroesStore";
import { usePreventBack } from "../../hooks/usePreventBack";
import { usePlateSlamAnimation } from "../../hooks/usePlateSlamAnimation";

import { useMultiplayerPhaseGate } from "../../hooks/useMultiplayerPhaseGate";
import { useTranslation } from "react-i18next";
import { formatQuestionWithName } from "../../utils/formatQuestionText";
import { GameMode } from "../../api/analytics";
import { sendPlayerReady } from "../../api/multiplayerSync";
import { sendMultiplayerRelay } from "../../api/multiplayerRelay";
import {
  ANSWER_CAST_MESSAGE_TYPE,
  mpPhaseAnswers,
} from "../../constants/onlineLobby";
import OnlineWaitPlayersOverlay from "../../components/online/OnlineWaitPlayersOverlay";
import { reportMultiplayerDiagnostic } from "../../utils/multiplayerDiagnostics";
import { TIKTOK_ACCENT } from "../../constants/tiktokTheme";
import type { TextInputInstance, ViewInstance } from "react-native";
import GameCoach from "../../components/game/GameCoach";
import { BlurTargetView } from "expo-blur";
import { useFirstGameGuide } from "../../game/useFirstGameGuide";
import { createScaledStyles, useScale, scaleOnce } from "../../utils/scale";
import TabletSplit from "../../components/common/TabletSplit";

type Nav = StackNavigationProp<GameStackParamList, "Question">;
type R = RouteProp<GameStackParamList, "Question">;

/** Longest written answer. */
const OPEN_INPUT_MAX_LEN = 30;
const RATE_GROUP_ID = "rate";

/* -------------------------------------------------------------------------- */
/* Avatar Pick Button (LOCAL, GAME-SPECIFIC) */
/* -------------------------------------------------------------------------- */


/* -------------------------------------------------------------------------- */

/** Landscape iPad: a right pane that vertically centres the keyboard. */
function KbDock({ on, children }: { on: boolean; children: React.ReactNode }) {
  if (!on) return <>{children}</>;
  return <View style={{ flex: 1, justifyContent: "center" }}>{children}</View>;
}

const QuestionScreen = () => {
  const { t } = useTranslation();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { sz } = useScale();
  const isTablet = Math.min(windowWidth, windowHeight) >= 768;
  // Landscape tablet: plate left, choices right; portrait stacks.
  // Pick grid: 3 per row on a portrait iPad, 2 (and bigger) on a landscape one.
  const pickLandscape = isTablet && windowWidth > windowHeight;
  const numCols = isTablet && !pickLandscape ? 3 : 2;
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const navigation = useNavigation<Nav>();
  usePreventBack();
  const { playerIndex } = useRoute<R>().params;

  /** Pick row: `px-6` + `cell` horizontal padding — avatar + label scale to fit. */

  /** Scales with screen; slot position uses % of hero so layout stays aligned on all sizes. */
  const numberFieldFontSize = useMemo(
    () => Math.round(Math.min(sz(40), Math.max(sz(22), windowWidth * 0.085))),
    [windowWidth, sz],
  );

  const completedRounds = useGameStore((s) => s.round);
  const activeRoundNumber = (completedRounds ?? 0) + 1;
  const mode = useGameStore((s) => s.mode) as GameMode;
  const onlineIsHost = useGameStore((s) => s.onlineIsHost);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const lives = useGameStore((s) => s.lives);
  const players = useGameStore((s) => s.players);
  const heroes = useHeroesStore((s) => s.heroes);
  const oddOneId = useGameStore((s) => s.oddOneId);
  const baseQuestionId = useGameStore((s) => s.currentBaseQuestionId);
  const oddQuestionId = useGameStore((s) => s.currentOddQuestionId);
  const questionNameTarget = useGameStore((s) => s.questionNameTarget);
  const impostorNameSubstitute = useGameStore((s) => s.impostorNameSubstitute);
  const gameQuestions = useGameStore((s) => s.gameQuestions);
  const setAnswer = useGameStore((s) => s.setAnswer);
  const { plateScale, plateOpacity, shakeX } = usePlateSlamAnimation();
  const numberInputScale = useRef(new Animated.Value(0.8)).current;
  const numberInputOpacity = useRef(new Animated.Value(0)).current;

  const currentPlayer = players[playerIndex];

  /** The game keyboard can be hidden with its own key; tapping the field shows it again. */
  const [keyboardVisible, setKeyboardVisible] = useState(true);
  const [numberAnswer, setNumberAnswer] = useState("");
  const [openAnswer, setOpenAnswer] = useState("");
  const [selectedPickId, setSelectedPickId] = useState<string | null>(null);

  const numberInputRef = useRef<any>(null);
  const openInputRef = useRef<TextInputInstance>(null);
  // First-game guide: the question plate, then where you answer.
  const guidePlateRef = useRef<ViewInstance>(null);
  const guideAnswerRef = useRef<ViewInstance>(null);
  /** What the guide blurs on Android (iOS blurs what is behind it anyway). */
  const guideBlurRef = useRef<ViewInstance>(null);
  const [guideReady, setGuideReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setGuideReady(true), 1100);
    return () => clearTimeout(id);
  }, []);
  // Party: every player once, as they get the phone. Online: on each player's own phone.
  const guide = useFirstGameGuide(
    "question",
    guideReady,
    mode === "ONLINE" ? undefined : players[playerIndex]?.id,
  );
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [rateSliderValue, setRateSliderValue] = useState(1);
  const sliderGestureRef = useRef(null);
  const numberHeroScale = useRef(new Animated.Value(1)).current;
  const [waitingAnswersSync, setWaitingAnswersSync] = useState(false);
  const answerSubmittedRef = useRef(false);

  /** Answer display font size — large base, shrinks for longer text. iOS uses adjustsFontSizeToFit. */

  const answersPhase = mpPhaseAnswers(activeRoundNumber);

  const isEliminatedSpectator =
    mode === "ONLINE" &&
    onlinePlayerId != null &&
    lives[onlinePlayerId] != null &&
    lives[onlinePlayerId] <= 0;

  const waitingForHostRound =
    mode === "ONLINE" &&
    !onlineIsHost &&
    (!baseQuestionId || !oddQuestionId || !oddOneId);

  useEffect(() => {
    if (waitingForHostRound || isEliminatedSpectator) return;
    void AudioManager.playBackgroundGame();
    return () => {
      void AudioManager.stopTensionLoop();
    };
  }, [waitingForHostRound, isEliminatedSpectator]);

  const specAnswerReadyRef = useRef(false);
  useEffect(() => {
    specAnswerReadyRef.current = false;
  }, [answersPhase]);

  useEffect(() => {
    if (!isEliminatedSpectator || specAnswerReadyRef.current) return;
    specAnswerReadyRef.current = true;
    setWaitingAnswersSync(true);
    sendPlayerReady(answersPhase);
    reportMultiplayerDiagnostic("answer_auto_ready_spectator", {
      onlinePlayerId: onlinePlayerId ?? null,
      answersPhase,
    });
  }, [answersPhase, isEliminatedSpectator, onlinePlayerId]);

  useMultiplayerPhaseGate({
    enabled: mode === "ONLINE" && waitingAnswersSync,
    phase: answersPhase,
    onReady: () => {
      setWaitingAnswersSync(false);
      navigation.replace("Results");
    },
  });

  // no extra rate animations – keep rate UX simple

  const playerRows = useMemo<Player[][]>(() => {
    const rows: Player[][] = [];
    for (let i = 0; i < players.length; i += numCols) {
      rows.push(players.slice(i, i + numCols));
    }
    return rows;
  }, [players, numCols]);

  const question: IQuestion | null = useMemo(() => {
    if (
      !currentPlayer ||
      !baseQuestionId ||
      !oddQuestionId ||
      !gameQuestions.length
    )
      return null;

    const isOdd = currentPlayer.id === oddOneId;
    const targetId = isOdd ? oddQuestionId : baseQuestionId;

    return gameQuestions.find((q) => q.id === targetId) ?? null;
  }, [currentPlayer, baseQuestionId, oddQuestionId, oddOneId, gameQuestions]);

  const isRate =
    question?.type === "rate" ||
    (question?.type === "number" &&
      (question.relatedGroupIds ?? []).some(
        (g) => g.trim().toLowerCase() === RATE_GROUP_ID,
      ));
  const isNumber = question?.type === "number" && !isRate;
  const isInput = question?.type === "input";
  const isPick = question?.type === "pick";

  useEffect(() => {
    const show =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hide =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const subShow = Keyboard.addListener(show, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const subHide = Keyboard.addListener(hide, () => {
      setKeyboardHeight(0);
    });
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  const scrollAnswerIntoView = useCallback(() => {
    const delay = Platform.OS === "ios" ? 120 : 320;
    requestAnimationFrame(() => {
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, delay);
    });
  }, []);

  React.useEffect(() => {
    // Splash sound fires in sync with the plate flying in
    void AudioManager.playRevealTitleSplash();
  }, []);

  React.useEffect(() => {
    if (!isNumber && !isInput) return;

    numberInputScale.setValue(0.8);
    numberInputOpacity.setValue(0);

    const anim = Animated.parallel([
      Animated.timing(numberInputScale, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.back(2.5)),
        useNativeDriver: true,
      }),
      Animated.timing(numberInputOpacity, {
        toValue: 1,
        duration: 260,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [isNumber, isInput, numberInputOpacity, numberInputScale]);

  if (!currentPlayer) return null;

  if (waitingForHostRound) {
    return (
      <SafeAreaView
        className="flex-1 bg-primary-700 justify-center items-center"
        edges={["right", "left"]}
      >
        <ActivityIndicator size="large" color="#ffffff" />
      </SafeAreaView>
    );
  }

  if (isEliminatedSpectator) {
    return (
      <SafeAreaView className="flex-1 bg-primary-700" edges={["right", "left"]}>
        <OnlineWaitPlayersOverlay visible={waitingAnswersSync} />
      </SafeAreaView>
    );
  }

  if (!question) return null;

  const questionDisplayText = formatQuestionWithName(question.text, {
    isImpostor: currentPlayer.id === oddOneId,
    substituteName: impostorNameSubstitute,
    yourLabel: questionNameTarget ?? t("question_name_your"),
  });

  const goToNextStep = () => {
    if (mode === "ONLINE") {
      setWaitingAnswersSync(true);
      sendPlayerReady(answersPhase);
      return;
    }
    const isLast = playerIndex >= players.length - 1;

    if (!isLast) {
      // replace instead of navigate: removes this screen from the stack so
      // old Question instances don't stay mounted during the whole round.
      navigation.replace("PassDeviceGameplay", {
        playerIndex: playerIndex + 1,
      });
    } else {
      navigation.replace("Results");
    }
  };

  const submitAnswerAndAdvance = (raw: string) => {
    const value = raw.trim().slice(0, 500);
    if (!value) return;
    if (answerSubmittedRef.current) return;
    answerSubmittedRef.current = true;
    setAnswer(currentPlayer.id, value);
    if (mode === "ONLINE") {
      sendMultiplayerRelay({
        type: ANSWER_CAST_MESSAGE_TYPE,
        answer: value,
      });
    }
    goToNextStep();
  };

  const handleSubmitNumber = () => {
    if (!numberAnswer.trim()) return;
    submitAnswerAndAdvance(numberAnswer);
  };

  const handleSubmitOpen = () => {
    const text = openAnswer.trim();
    if (!text) return;
    submitAnswerAndAdvance(text);
  };


  const handleNumberChange = (text: string) => {
    const digitsOnly = text.replace(/\D/g, "").slice(0, 4);
    setNumberAnswer(digitsOnly);

    if (!digitsOnly) return;

    Animated.sequence([
      Animated.timing(numberInputScale, {
        toValue: 1.04,
        duration: 80,
        useNativeDriver: true,
      }),
      Animated.spring(numberInputScale, {
        toValue: 1,
        friction: 6,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleRateSelect = (value: number) => {
    submitAnswerAndAdvance(String(value));
  };

  const handlePickPlayer = (pickedId: string) => {
    setSelectedPickId(pickedId);
  };

  const confirmPickPlayer = () => {
    if (!selectedPickId) return;
    submitAnswerAndAdvance(selectedPickId);
  };

  const getRateImage = ():
    | import("react-native").ImageSourcePropType
    | null => {
    const vanessa = heroes.find(
      (h) =>
        h.slug?.toLowerCase().replace(/-/g, "_") === "silent_vanessa" ||
        h.slug?.toLowerCase().includes("vanessa"),
    );
    if (!currentPlayer?.characterId) return vanessa?.rateImage ?? null;
    const hero = resolvePlayerHero(heroes, currentPlayer);
    return hero?.rateImage ?? vanessa?.rateImage ?? null;
  };

  const isLandscapeTablet = isTablet && windowWidth > windowHeight;
  // Landscape iPad, INPUT: plate + answer field on the left, the keyboard centred
  // in the right pane (portrait keeps it docked at the bottom).
  const kbSide = isLandscapeTablet && isInput;
  // Landscape iPad, NUMBER: question with the number pad right under it on the
  // left, the number answer + confirm on the right.
  const numberKbLeft = isLandscapeTablet && isNumber && !isRate && !isInput;
  const useSplit = isLandscapeTablet && !isInput && !kbSide;
  const rightTop = (n: number) => (useSplit ? 0 : scaleOnce(n));
  /** Landscape iPad pick: the question stays put on the left, only the heroes scroll. */
  const fixedLeft = useSplit && isPick;
  /** Visible height of the question scroll (fixedLeft: the split gets exactly this). */
  const [scrollViewH, setScrollViewH] = useState(0);
  const paneW = useSplit ? ((windowWidth * 0.92 - sz(24)) * 1.1) / 2.1 : 0;
  const tabletAvatar = useSplit
    ? Math.min(sz(pickLandscape ? 230 : 164), (paneW / numCols) * 0.82)
    : undefined;

  const needsKeyboardLift = keyboardHeight > 0 && isInput;
  /** Android: KAV + window resize often fail with edge-to-edge; reserve bottom inset explicitly. */
  const androidKeyboardPad =
    Platform.OS === "android" && needsKeyboardLift
      ? keyboardHeight + insets.bottom
      : 0;
  const iosKeyboardScrollPad =
    Platform.OS === "ios" && needsKeyboardLift
      ? Math.min(keyboardHeight, sz(120))
      : 0;

  return (
    <View style={{ flex: 1 }}>
    <BlurTargetView ref={guideBlurRef} style={{ flex: 1 }}>
    <FullBleedStack
      rootStyle={{ flex: 1, backgroundColor: "#0a0a0a" }}
      backdrop={
        <ImageBackgroundWithLoadGate
          source={{ uri: "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/812ae730-ae76-4e68-8dbe-817eef639d60-question-test-bg.webp" }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      }
    >
      <SafeAreaView
        className="flex-1"
        style={{ backgroundColor: "transparent" }}
        edges={["right", "left"]}
      >
        <KeyboardAvoidingView
          style={styles.keyboardAvoiding}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          enabled={isInput}
          keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
        >
          <View
            style={[
              styles.keyboardAvoiding,
              kbSide && { flexDirection: "row" },
              androidKeyboardPad > 0 && {
                paddingBottom: androidKeyboardPad,
              },
            ]}
          >
            <ScrollView
              ref={scrollRef}
              style={styles.questionScroll}
              scrollEnabled={!fixedLeft}
              onLayout={(e) => setScrollViewH(e.nativeEvent.layout.height)}
              nestedScrollEnabled
              waitFor={isRate ? [sliderGestureRef] : undefined}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={{
                // Landscape iPad: less top space so the question and the
                // keyboard always fit the (short) height.
                paddingTop: fixedLeft ? 0 : isLandscapeTablet ? sz(32) : scaleOnce(96),
                // Tablets (pick): the confirm bar floats over a fixed reserved
                // space, so choosing an answer never pushes the content up.
                paddingBottom: fixedLeft
                  ? 0
                  : (isTablet && isPick
                    ? sz(150) + insets.bottom
                    : isNumber || isInput || isRate
                      ? 32
                      : 140) + iosKeyboardScrollPad,
                flexGrow: 1,
                justifyContent: isTablet ? "center" : "space-between",
              }}
            >
          <Animated.View
            style={[
              {
                transform: [
                  {
                    translateX: shakeX,
                  },
                ],
              },
              isTablet && {
                maxWidth: useSplit ? windowWidth * 0.92 : sz(600),
                alignSelf: "center",
                width: "100%",
              },
              // A definite height, so the right pane scrolls inside itself and
              // the left pane centres on the screen, not on the whole grid.
              fixedLeft && { height: scrollViewH || windowHeight },
            ]}
          >
            <TabletSplit
              enabled={useSplit}
              scrollRight={fixedLeft}
              rightContentStyle={
                fixedLeft
                  ? { paddingTop: sz(32), paddingBottom: sz(150) + insets.bottom }
                  : undefined
              }
              left={
            <>
            <View style={{ paddingHorizontal: sz(24) }}>
              <Animated.View
                ref={guidePlateRef as any}
                style={[
                  styles.namePlateShadow,
                  {
                    opacity: plateOpacity,
                    transform: [{ scale: plateScale }],
                  },
                ]}
              >
                <ImageBackground
                  source={backgrounds.bg005}
                  resizeMode="stretch"
                  imageStyle={{ borderRadius: scaleOnce(18) }}
                  style={styles.namePlate}
                >
                  {/* <LinearGradient
                  colors={["#FFF7EC", "#F3E1C8"]}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                  style={StyleSheet.absoluteFill}
                /> */}

                  {/* CONTENT */}
                  <CustomText
                    variant="p"
                    className="text-center"
                    textColor="#762a05"
                    sizeDelta={2}
                    style={{ fontFamily: "Tektur-SemiBold" }}
                  >
                    {t("question_round", { round: activeRoundNumber })}
                  </CustomText>

                  <View style={styles.nameDivider} />

                  <CustomText
                    variant="h5"
                    className="text-center"
                    textColor="#592410"
                    allowWrap
                    sizeDelta={10}
                    style={{ fontFamily: "SofiaSansExtraCondensed-SemiBold" }}
                  >
                    {questionDisplayText}
                  </CustomText>

                  {/* Written answer — a TikTok-style field inside the plate, right under the question. */}
                  {isInput && (
                    <View ref={guideAnswerRef} style={styles.openField}>
                      <TextInput
                        ref={openInputRef}
                        value={openAnswer}
                        onChangeText={(v) =>
                          setOpenAnswer(v.slice(0, OPEN_INPUT_MAX_LEN))
                        }
                        onFocus={() => {
                          setIsInputFocused(true);
                          scrollAnswerIntoView();
                        }}
                        onBlur={() => setIsInputFocused(false)}
                        maxLength={OPEN_INPUT_MAX_LEN}
                        placeholder={t("question_open_placeholder")}
                        placeholderTextColor="rgba(255,255,255,0.55)"
                        selectionColor={TIKTOK_ACCENT}
                        cursorColor={TIKTOK_ACCENT}
                        keyboardAppearance="dark"
                        autoCapitalize="characters"
                        autoCorrect={false}
                        spellCheck={false}
                        onPressIn={() => setKeyboardVisible(true)}
                        // The game's own keyboard is used instead of the device one.
                        showSoftInputOnFocus={false}
                        returnKeyType="send"
                        onSubmitEditing={handleSubmitOpen}
                        style={styles.openFieldInput}
                      />
                      <CamText variant="subtitle" style={styles.openFieldCounter}>
                        {`${openAnswer.length}/${OPEN_INPUT_MAX_LEN}`}
                      </CamText>
                    </View>
                  )}

                  <View style={styles.nameDivider} />

                  <CustomText
                    variant="p-small"
                    className="text-center"
                    textColor="#762a05"
                    sizeDelta={2}
                    style={{ fontFamily: "Onest-SemiBold" }}
                  >
                    {isPick && t("question_hint_pick")}
                    {isRate && t("question_hint_rate")}
                    {isNumber && t("question_hint_number")}
                    {isInput && t("question_hint_input")}
                  </CustomText>

                </ImageBackground>
              </Animated.View>
            </View>
            {numberKbLeft && keyboardVisible && (
              <View style={{ marginTop: sz(16) }}>
                <GameKeyboard
                  layout="number"
                  value={numberAnswer}
                  onChangeText={handleNumberChange}
                  maxLength={4}
                  bottomInset={0}
                  onClose={() => setKeyboardVisible(false)}
                  onConfirm={handleSubmitNumber}
                  confirmDisabled={!numberAnswer}
                />
              </View>
            )}
            </>
              }
              right={
            <>
            {/* CONTENT */}
            {isPick && (
              <View
                ref={guideAnswerRef}
                className="px-6"
                style={{ marginTop: rightTop(64) }}
              >
                {playerRows.map((row, rowIndex) => (
                  <View key={`row-${rowIndex}`} style={styles.row}>
                    {row.map((player) => {
                      const characterData = resolvePlayerHero(heroes, player);
                      const isSelected = selectedPickId === player.id;
                      const isDimmed = !!selectedPickId && !isSelected;
                      return (
                        <View
                          key={player.id}
                          style={[
                            styles.cell,
                            isTablet && { width: `${100 / numCols}%` },
                            isDimmed && { opacity: 0.85 },
                          ]}
                        >
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => handlePickPlayer(player.id)}
                            style={styles.avatarPressable}
                          >
                            <View
                              style={[
                                styles.avatarWrapper,
                                isSelected && styles.avatarWrapperSelected,
                                isSelected && tabletAvatar
                                  ? { borderRadius: tabletAvatar / 2 + 2 }
                                  : null,
                              ]}
                            >
                              {isSelected && (
                                <LinearGradient
                                  colors={["#ff8800", "#ffc200", "#ffee58"]}
                                  start={{ x: 0, y: 0 }}
                                  end={{ x: 1, y: 1 }}
                                  style={[
                                    StyleSheet.absoluteFill,
                                    { borderRadius: tabletAvatar ? tabletAvatar / 2 + 2 : scaleOnce(83) },
                                  ]}
                                />
                              )}
                              {characterData?.profileImage && (
                                <AppImage
                                  source={characterData.profileImage}
                                  style={[
                                    styles.avatarImage,
                                    tabletAvatar
                                      ? { width: tabletAvatar, height: tabletAvatar }
                                      : null,
                                  ]}
                                  contentFit="contain"
                                />
                              )}
                            </View>
                          </Pressable>
                          <CustomButton
                            title={player.name}
                            btnSize={pickLandscape ? "sm" : "xs"}
                            fontSize={pickLandscape ? "md" : "sm"}
                            glow
                            fullWidth
                            buttonClassName="-mt-4"
                            onPress={() => handlePickPlayer(player.id)}
                            backgroundImage={backgrounds.bg018}
                            glowColor={isSelected ? "rgba(255,220,100,1)" : "rgba(255,204,0,1)"}
                            glowIntensity={isSelected ? 16 : 8}
                            shadowColor={isSelected ? "#a85000" : "#834400"}
                            borderColor={isSelected ? "#ffd060" : undefined}
                            borderWidth={isSelected ? 1.5 : undefined}
                          />
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}

            {isRate && (
              <View ref={guideAnswerRef} className="px-6" style={{ marginTop: rightTop(40) }}>
                <RatingSlider
                  value={rateSliderValue}
                  onValueChange={setRateSliderValue}
                  gestureRef={sliderGestureRef}
                  railFrameImage="https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/b179af07-61f2-46ea-812e-79ed27826ed0-border2.webp"
                />
                <View style={styles.numberButtonWrap}>
                  <CustomButton
                    title={t("question_number_confirm")}
                    onPress={() => handleRateSelect(rateSliderValue)}
                    backgroundImage={backgrounds.bg026}
                    glow
                    glowColor="rgba(41,255,25,0.8)"
                    shadowColor="#005f07"
                    horizontalPadding={48}
                    fullWidth
                    buttonClassName="-mt-12"
                  />
                </View>
              </View>
            )}

{/* isInput SEND button is rendered outside the ScrollView below */}

            {isNumber && !isRate && !isInput && (
              <View ref={guideAnswerRef} className="px-0" style={{ marginTop: rightTop(40) }}>
                <Animated.View
                  style={{
                    opacity: numberInputOpacity,
                    transform: [{ scale: numberInputScale }],
                  }}
                >
                  <View style={styles.numberImageWrap}>
                    <Pressable
                      style={styles.numberImagePressable}
                      onPress={() => {
                        numberInputRef.current?.focus?.();
                        setKeyboardVisible(true);
                      }}
                      onPressIn={() => {
                        Animated.spring(numberHeroScale, {
                          toValue: 1.08,
                          friction: 4,
                          useNativeDriver: true,
                        }).start();
                      }}
                      onPressOut={() => {
                        Animated.spring(numberHeroScale, {
                          toValue: 1,
                          friction: 4,
                          useNativeDriver: true,
                        }).start();
                      }}
                    >
                      <Animated.View
                        style={[
                          styles.numberImageFullWrap,
                          { transform: [{ scale: numberHeroScale }] },
                        ]}
                      >
                        {(() => {
                          const rateImg = getRateImage();
                          return rateImg ? (
                            <AppImage
                              source={rateImg}
                              style={styles.numberImageFull}
                              contentFit="contain"
                            />
                          ) : null;
                        })()}
                        <View style={styles.numberImageInputOverlay}>
                          <View style={styles.numberFieldSlot}>
                            <CustomInput
                              ref={numberInputRef}
                              value={numberAnswer}
                              onChangeText={handleNumberChange}
                              keyboardType="numeric"
                              // The game's own number pad is used instead of the device one.
                              showSoftInputOnFocus={false}
                              maxLength={4}
                              placeholder={t("question_number_placeholder")}
                              placeholderTextColor="rgba(89,36,16,0.5)"
                              unstyled
                              inputStyle={[
                                styles.numberImageHiddenInput,
                                {
                                  fontSize: numberFieldFontSize,
                                  textAlign: "center",
                                },
                              ]}
                            />
                            <View
                              style={styles.numberImageValueDisplay}
                              pointerEvents="none"
                            >
                              <CustomText
                                variant="h4-headline"
                                allowWrap
                                className="text-center"
                                textColor="#592410"
                                style={{
                                  fontSize: numberFieldFontSize,
                                  width: "100%",
                                  textAlign: "center",
                                }}
                              >
                                {numberAnswer || "?"}
                              </CustomText>
                            </View>
                          </View>
                        </View>
                      </Animated.View>
                    </Pressable>
                  </View>
                  <View style={styles.numberButtonWrap}>
                    <CustomButton
                      title={t("question_number_confirm")}
                      onPress={handleSubmitNumber}
                      backgroundImage={backgrounds.bg026}
                      glow
                      glowColor="rgba(41,255,25,0.8)"
                      shadowColor="#005f07"
                      horizontalPadding={48}
                      fullWidth
                      buttonClassName="-mt-12"
                    />
                  </View>
                </Animated.View>
              </View>
            )}

            </>
              }
            />

            {/* {isPick && (
            <CustomText variant="p" className="text-center px-8 mt-10">
              Pick whoever you think fits this question best
              {"\n"}(you can pick yourself as well)
            </CustomText>
          )} */}
          </Animated.View>
            </ScrollView>

            <KbDock on={kbSide}>
            {/* Number pad — outside the scroll so it stays at the bottom */}
            {isNumber && !isRate && !isInput && keyboardVisible && !numberKbLeft && (
              <GameKeyboard
                layout="number"
                value={numberAnswer}
                onChangeText={handleNumberChange}
                maxLength={4}
                bottomInset={insets.bottom}
                onClose={() => setKeyboardVisible(false)}
                onConfirm={handleSubmitNumber}
                confirmDisabled={!numberAnswer}
              />
            )}

            {/* CONFIRM button for pick type */}
            {isPick && selectedPickId && (
              <View
                style={[
                  styles.openEmbedButtonBar,
                  isTablet && {
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: 0,
                    width: "100%",
                    alignItems: "center",
                  },
                  { paddingBottom: Math.max(insets.bottom, sz(16)) + sz(8) },
                ]}
              >
                <CustomButton
                  title={t("question_number_confirm")}
                  onPress={confirmPickPlayer}
                  backgroundImage={backgrounds.bg026}
                  glow
                  glowColor="rgba(41,255,25,0.8)"
                  shadowColor="#005f07"
                  horizontalPadding={48}
                  fullWidth
                />
              </View>
            )}

            {/* SEND button — outside scroll so it stays visible above keyboard */}
            {isInput && (
              <View
                style={[
                  styles.openEmbedButtonBar,
                  isTablet && { width: "100%", maxWidth: "88%", alignSelf: "center" },
                  androidKeyboardPad > 0 && { paddingBottom: androidKeyboardPad + 8 },
                ]}
              >
                {keyboardVisible && !isTablet && (
                  <View style={styles.keyboardBleed}>
                    <GameKeyboard
                      value={openAnswer}
                      onChangeText={(v) => setOpenAnswer(v.slice(0, OPEN_INPUT_MAX_LEN))}
                      maxLength={OPEN_INPUT_MAX_LEN}
                      capitalize="characters"
                      onClose={() => setKeyboardVisible(false)}
                      onConfirm={handleSubmitOpen}
                      confirmDisabled={!openAnswer.trim()}
                    />
                  </View>
                )}
                <View style={{ opacity: openAnswer.trim() ? 1 : 0.38 }}>
                  <CustomButton
                    title={t("question_open_send")}
                    onPress={handleSubmitOpen}
                    backgroundImage={backgrounds.bg026}
                    glow
                    glowColor="rgba(41,255,25,0.8)"
                    shadowColor="#005f07"
                    horizontalPadding={48}
                    fullWidth
                  />
                </View>
              </View>
            )}
            {/* Tablets: the keyboard is docked at the bottom at the full window width, outside the capped column. */}
            {isInput && isTablet && keyboardVisible && (
              <GameKeyboard
                value={openAnswer}
                onChangeText={(v) => setOpenAnswer(v.slice(0, OPEN_INPUT_MAX_LEN))}
                maxLength={OPEN_INPUT_MAX_LEN}
                capitalize="characters"
                bottomInset={insets.bottom}
                onClose={() => setKeyboardVisible(false)}
                onConfirm={handleSubmitOpen}
                confirmDisabled={!openAnswer.trim()}
              />
            )}
            </KbDock>
          </View>
        </KeyboardAvoidingView>
      <OnlineWaitPlayersOverlay
        visible={mode === "ONLINE" && waitingAnswersSync}
        variant="popup"
      />
    </SafeAreaView>
    </FullBleedStack>
    </BlurTargetView>
      {guide.visible && (
        <GameCoach
          blurTarget={guideBlurRef}
          steps={[
            { target: guidePlateRef, title: t("guide_question_title"), body: t("guide_question_body") },
            { target: guideAnswerRef, title: t("guide_answer_title"), body: t(guide.online ? "guide_answer_body_online" : "guide_answer_body") },
          ]}
          onDone={guide.done}
          onSkip={guide.skip}
        />
      )}
    </View>
  );
};

export default QuestionScreen;

/* -------------------------------------------------------------------------- */
/* STYLES */
/* -------------------------------------------------------------------------- */

const styles = createScaledStyles({
  // Written-answer field: dark translucent box, white text, red caret, counter.
  openField: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 52,
    alignSelf: "stretch",
    marginTop: 14,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: "rgba(22,24,35,0.85)",
  },
  openFieldInput: {
    flex: 1,
    height: "100%",
    padding: 0,
    color: "#FFFFFF",
    fontFamily: "TikTokSans-SemiBold",
    fontSize: 18,
  },
  openFieldCounter: {
    fontSize: 13,
  },
  keyboardAvoiding: {
    flex: 1,
  },
  questionScroll: {
    flex: 1,
  },
  row: {
    flexDirection: "row",
    // gap: 32,
    marginBottom: 40,
    width: "100%",
  },

  cell: {
    width: "50%",
    paddingHorizontal: 16, // ≈ 32px gap
    alignItems: "center",
    justifyContent: "center",
  },

  nameDivider: {
    width: "88%",
    height: 1,
    marginVertical: 8,
    backgroundColor: "rgba(89,36,16,0.5)",
  },
  avatarCircle: {
    justifyContent: "center",
    alignItems: "center",
    shadowOffset: { width: 0, height: 6 },
  },
  avatarPressable: {
    width: "100%",
    alignItems: "center",
  },
  avatarWrapper: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: -12,
  },
  avatarWrapperSelected: {
    padding: 1.5,
    borderRadius: 83,
    overflow: "hidden",
    transform: [{ scale: 1.05 }],
  },
  avatarImage: {
    width: 164,
    height: 164,
  },
  headerContainer: {
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.85)",
    borderRadius: 20,
    marginVertical: 24,
    marginHorizontal: 24,
    padding: 24,
    position: "relative",
    backgroundColor: "rgba(0,0,0,0.25)",

    // iOS shadow (bottom)
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 16,

    // Android
    elevation: 14,
  },

  roundButton: {
    position: "absolute",
    top: -22,
    alignSelf: "center",

    backgroundColor: "#FA3A00",
    paddingVertical: 10,
    paddingHorizontal: 40,
    borderRadius: 32,

    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.7,
    shadowRadius: 10,
    elevation: 10,
  },

  headerGlowWrapper: {
    position: "relative",
    marginHorizontal: 24,
    marginVertical: 24,
  },

  headerBackGlow: {
    position: "absolute",
    top: -45, // излиза над card-а
    left: -20,
    right: -20,
    height: 120, // височина на светлината

    backgroundColor: "rgba(250, 58, 0, 0.45)", // 🔴 ЧЕРВЕНО

    borderRadius: 80,

    // iOS – истински blur halo
    shadowColor: "#FA3A00",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 60,

    // Android – най-доброто възможно
    elevation: 24,
  },
  namePlateShadow: {
    shadowColor: "#fff",
    shadowOpacity: 1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 14,
    zIndex: 999,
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
  questionText: {},
  questionSubText: {},
  numberInputCard: {
    // backgroundColor: "rgba(255,247,236,0.95)",
    // borderRadius: 18,
    // borderWidth: 1,
    // borderColor: "rgba(89,36,16,0.3)",
    // padding: 20,
    // shadowColor: "#592410",
    // shadowOffset: { width: 0, height: 4 },
    // shadowOpacity: 0.2,
    // shadowRadius: 8,
    // elevation: 6,
  },
  numberInputWrapper: {
    position: "relative",
    minHeight: 96,
    overflow: "hidden",
    borderRadius: 18,
    marginBottom: 16,
  },
  numberInputImageContainer: {
    ...StyleSheet.absoluteFill,
    borderRadius: 18,
  },
  numberInputImage: {
    // borderRadius: 18,
  },
  numberInputOverlay: {
    ...StyleSheet.absoluteFill,
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: "center",
  },
  numberInputField: {
    fontSize: 24,
    paddingVertical: 0,
    paddingHorizontal: 0,
    backgroundColor: "transparent",
    color: "#592410",
    width: "100%",
  },
  numberImageWrap: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    alignItems: "center",
  },
  numberImagePressable: {
    position: "relative",
    width: "76%",
    alignSelf: "center",
    aspectRatio: 3 / 4,
  },
  numberImageFullWrap: {
    width: "100%",
    height: "100%",
    position: "relative",
  },
  numberImageFull: {
    width: "100%",
    height: "100%",
  },
  /** % of hero frame — same visual anchor on phones and tablets */
  numberImageInputOverlay: {
    position: "absolute",
    top: "12.5%",
    left: "26%",
    right: "19%",
    alignItems: "center",
    justifyContent: "center",
  },
  numberFieldSlot: {
    width: "100%",
    minHeight: 44,
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
  numberImageHiddenInput: {
    width: "100%",
    paddingVertical: 6,
    paddingHorizontal: 0,
    backgroundColor: "transparent",
    color: "#592410",
    textAlign: "center",
    fontWeight: "700",
    opacity: 0.02,
    ...(Platform.OS === "android"
      ? { textAlignVertical: "center" as const, includeFontPadding: false }
      : {}),
  },
  numberImageValueDisplay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  numberButtonWrap: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    alignItems: "center",
  },
  openInputBlock: {
    width: "100%",
    alignSelf: "stretch",
    alignItems: "stretch",
  },
  openInputCard: {
    width: "100%",
    borderRadius: 18,
    overflow: "hidden",
    position: "relative",
  },
  openInputBgImage: {
    borderRadius: 18,
  },
  openInputCardContent: {
    width: "100%",
    paddingHorizontal: 8,
    paddingVertical: 64,
    position: "relative",
    zIndex: 1,
  },
  openInputRow: {
    width: "100%",
    justifyContent: "center",
  },
  openInputMeasureText: {
    position: "absolute",
    opacity: 0,
    left: 0,
    top: 0,
    fontFamily: "SeymourOne-Regular",
    padding: 0,
    margin: 0,
  },
  openInputButtonWrap: {
    marginTop: 8,
    width: "100%",
    alignSelf: "stretch",
  },
  openInputField: {
    width: "100%",
    textAlign: "center",
    color: "#592410",
    paddingHorizontal: 8,
    ...(Platform.OS === "android"
      ? {
          textAlignVertical: "center" as const,
          includeFontPadding: false as const,
          paddingVertical: 0,
        }
      : { paddingVertical: 0 }),
  },
  // The keyboard spans the full width, past the bar's side padding.
  keyboardBleed: {
    marginHorizontal: -24,
    marginBottom: 12,
  },
  openEmbedButtonBar: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    paddingTop: 8,
  },
});
