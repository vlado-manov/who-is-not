import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, View, StyleSheet } from "react-native";
import { useDemoUnlocks } from "../../store/useDemoUnlocks";
import { resetFirstGameGuide } from "../../game/useFirstGameGuide";
import { resetVideoCallTip } from "../../game/useVideoCallTip";
import {
  CompositeNavigationProp,
  useFocusEffect,
  useNavigation,
} from "@react-navigation/native";
import AudioManager from "../../utils/audioManager";
import { StackNavigationProp } from "@react-navigation/stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import FullBleedStack from "../../components/FullBleedStack";
import ImageBackgroundWithLoadGate from "../../components/ImageBackgroundWithLoadGate";
import CustomButton from "../../components/common/CustomButton";
import CustomText from "../../components/common/CustomText";
import ScreenTopBar from "../../components/common/ScreenTopBar";
import { useUserSettingsSheet } from "../../context/UserSettingsModalContext";
import {
  CreateGameStackParamList,
  GameStackParamList,
  OnboardingStackParamList,
  RootStackParamList,
} from "../../navigation/types";
import { useHeroesStore } from "../../store/useHeroesStore";
import { backgrounds } from "../../../assets/backgrounds";
import { useResponsive } from "../../utils/responsive";
import {
  DEV_IDS,
  seedCreateGameHeroPickerFlow,
  seedDevLabBase,
  seedLivesRevealScreen,
  seedPassDeviceGameplay,
  seedResultsBonusScreen,
  seedResultsBonusWithHeroes,
  seedPlayerDeathContinue,
  seedPlayerDeathWatchDemo,
  seedPreReveal,
  getRandomDevQuestionPair,
  seedQuestionScreenWithTexts,
  seedResultsScreen,
  seedResultsScreenOfType,
  seedResultsScreenWithHeroes,
  seedRevealLose,
  seedRevealWin,
  seedRoundScreen,
  seedVoteNow,
  seedVoteScreen,
  seedWinnerCelebration,
  seedDeathMatchLocal,
  seedDeathMatchOnline,
  seedDeathMatchWinnerSingle,
  seedDeathMatchWinnerTie,
  heroButtonGroups,
  seedHeroButtons,
  seedOnlineSpectatorQuestion,
  seedOnlineSpectatorVote,
  seedOnlineHostPreview,
  seedOnlineGuestPreview,
  seedOnlineResults,
} from "../../dev/seedDevMultiplayerLab";
import { useGameStore } from "../../store/useGameStore";
import DevHeroPickerModal from "./DevHeroPickerModal";
import CamButton from "../../components/cam/CamButton";
import CamSheet from "../../components/cam/CamSheet";
import CamText from "../../components/cam/CamText";
import CamTextInput from "../../components/cam/CamTextInput";
import type { QuestionTypeApi } from "../../types/question";
import OnlineJoinRoomModal from "../../components/modals/OnlineJoinRoomModal";
import OnlineWaitPlayersOverlay from "../../components/online/OnlineWaitPlayersOverlay";

/** Longest question text the lab prompt accepts. */
const QUESTION_TEXT_MAX = 160;

type Nav = CompositeNavigationProp<
  StackNavigationProp<OnboardingStackParamList, "DevMultiplayerLab">,
  StackNavigationProp<RootStackParamList>
>;

type Row = { label: string; onPress: () => void };

export default function DevMultiplayerLabScreen() {
  const navigation = useNavigation<Nav>();
  const { openUserSettings } = useUserSettingsSheet();
  const { t } = useTranslation();
  const { horizontalPadding, topIconSize } = useResponsive();

  const [heroPickerVisible, setHeroPickerVisible] = useState(false);
  const pendingHeroAction = useRef<((heroId: string) => void) | null>(null);

  const openHeroPicker = useCallback((action: (heroId: string) => void) => {
    pendingHeroAction.current = action;
    setHeroPickerVisible(true);
  }, []);

  const handleHeroSelected = useCallback((heroId: string) => {
    pendingHeroAction.current?.(heroId);
    pendingHeroAction.current = null;
    setHeroPickerVisible(false);
  }, []);

  /** Several heroes at once (who answers on the results screen). */
  const [multiPick, setMultiPick] = useState<{
    action: (ids: string[]) => void;
    min: number;
    max: number;
  } | null>(null);
  /** Opens the hero grid for `count` picks (or min–max), then runs `action`. */
  const pickHeroes = (min: number, max: number, action: (ids: string[]) => void) =>
    setMultiPick({ action, min, max });

  const handleHeroPickerClose = useCallback(() => {
    pendingHeroAction.current = null;
    setHeroPickerVisible(false);
  }, []);

  useEffect(() => {
    void useHeroesStore.getState().loadHeroes();
  }, []);
  // Rebuilt when the heroes load or change.
  const heroes = useHeroesStore((s) => s.heroes);
  const heroGroups = useMemo(() => heroButtonGroups(), [heroes]);

  // The lab is always silent, however it was reached (opened from the menu or
  // returned to from a game screen): everything is stopped. Nothing is resumed
  // on the way out — the menu or the game screen that opens next starts its
  // own music.
  useFocusEffect(
    useCallback(() => {
      AudioManager.stopAllSounds();
    }, []),
  );

  const go = <T extends keyof GameStackParamList>(
    seed: () => void,
    screen: T,
    params?: GameStackParamList[T]
  ) => {
    seed();
    navigation.navigate(
      "Game",
      (params === undefined
        ? { screen }
        : { screen, params }) as never
    );
  };

  /** Question type waiting for its texts; null when the prompt is closed. */
  const [questionPromptType, setQuestionPromptType] =
    useState<QuestionTypeApi | null>(null);
  const [baseQuestionText, setBaseQuestionText] = useState("");
  const [oddQuestionText, setOddQuestionText] = useState("");
  /** Heroes picked to answer (empty = the three sample players). */
  const [questionHeroIds, setQuestionHeroIds] = useState<string[]>([]);

  const openQuestionPrompt = (type: QuestionTypeApi) => {
    setBaseQuestionText("");
    setOddQuestionText("");
    setQuestionHeroIds([]);
    setQuestionPromptType(type);
  };

  /** The prompt to reopen once the hero grid closes (picked or cancelled). */
  const reopenPromptRef = useRef<QuestionTypeApi | null>(null);

  /** Two modals can't be open at once: close the prompt, pick, then reopen it. */
  const pickQuestionHeroes = () => {
    const type = questionPromptType;
    if (!type) return;
    reopenPromptRef.current = type;
    setQuestionPromptType(null);
    setTimeout(() => pickHeroes(3, 10, (ids) => setQuestionHeroIds(ids)), 350);
  };

  /** Opens the question screen; empty fields fall back to a random pair. */
  const openQuestionScreen = (asImpostor: boolean, useRandom: boolean) => {
    const type = questionPromptType;
    if (!type) return;
    const random = getRandomDevQuestionPair(type);
    const texts = useRandom
      ? random
      : {
          base: baseQuestionText.trim() || random.base,
          odd: oddQuestionText.trim() || random.odd,
        };
    setQuestionPromptType(null);
    go(
      () => seedQuestionScreenWithTexts(type, texts, asImpostor, questionHeroIds),
      "Question",
      { playerIndex: 0 },
    );
  };

  const goCreate = <T extends keyof CreateGameStackParamList>(
    seed: () => void,
    screen: T,
    params?: CreateGameStackParamList[T]
  ) => {
    seed();
    navigation.navigate(
      "CreateGame",
      (params === undefined
        ? { screen }
        : { screen, params }) as never
    );
  };

  /** Online previews: the join-room modal and the wait overlays (rendered offline). */
  const [joinModalVisible, setJoinModalVisible] = useState(false);
  const [waitPreview, setWaitPreview] = useState<{
    variant: "popup" | "fullscreen";
    messageKey: string;
  } | null>(null);

  const onlineRows: Row[] = [
    {
      label: "Online - host: room created, code + 4 players",
      onPress: () => goCreate(seedOnlineHostPreview, "OnlineHost"),
    },
    {
      label: "Online - guest waiting room (waiting for host)",
      onPress: () => goCreate(seedOnlineGuestPreview, "OnlineJoin"),
    },
    {
      label: "Online - host + video-call tip (first time)",
      onPress: () => {
        resetVideoCallTip();
        goCreate(seedOnlineHostPreview, "OnlineHost");
      },
    },
    {
      label: "Online - guest + video-call tip (first time)",
      onPress: () => {
        resetVideoCallTip();
        goCreate(seedOnlineGuestPreview, "OnlineJoin");
      },
    },
    {
      label: "Online - join room modal (enter code)",
      onPress: () => setJoinModalVisible(true),
    },
    {
      label: "Online wait - popup: other players (answers / votes)",
      onPress: () =>
        setWaitPreview({ variant: "popup", messageKey: "online_wait_other_players" }),
    },
    {
      label: "Online wait - popup: hero / name / intro",
      onPress: () =>
        setWaitPreview({ variant: "popup", messageKey: "online_wait_hero_intro" }),
    },
    {
      label: "Online wait - fullscreen (spectator style)",
      onPress: () =>
        setWaitPreview({ variant: "fullscreen", messageKey: "online_wait_other_players" }),
    },
    {
      label: "Online results (no chat)",
      onPress: () => go(() => seedOnlineResults(), "Results"),
    },
  ];

  const rows: Row[] = [
    {
      label: "Create - Players number",
      onPress: () => {
        useGameStore.getState().reset();
        navigation.navigate("CreateGame", { screen: "PlayersNumber" } as never);
      },
    },
    {
      label: "Create - HeroPicker (slot 1 · 5 players)",
      onPress: () =>
        goCreate(
          () => seedCreateGameHeroPickerFlow(5),
          "HeroPicker",
          { index: 1 },
        ),
    },
    {
      label: "Create - HeroPicker (slot 2 · 5 players)",
      onPress: () =>
        goCreate(
          () => seedCreateGameHeroPickerFlow(5),
          "HeroPicker",
          { index: 2 },
        ),
    },
    {
      label: "Create - HeroPicker (slot 3 · 5 players)",
      onPress: () =>
        goCreate(
          () => seedCreateGameHeroPickerFlow(5),
          "HeroPicker",
          { index: 3 },
        ),
    },
    {
      label: "Create - HeroPicker (slot 1 · 8 players)",
      onPress: () =>
        goCreate(
          () => seedCreateGameHeroPickerFlow(8),
          "HeroPicker",
          { index: 1 },
        ),
    },
    // Question screens first ask which texts to show (or pick random ones).
    {
      label: "Question - pick",
      onPress: () => openQuestionPrompt("pick"),
    },
    {
      label: "Question - number",
      onPress: () => openQuestionPrompt("number"),
    },
    {
      label: "Question - rate",
      onPress: () => openQuestionPrompt("rate"),
    },
    {
      label: "Question - input",
      onPress: () => openQuestionPrompt("input"),
    },
    {
      label: "Pass device - gameplay (holder 0)",
      onPress: () =>
        go(seedPassDeviceGameplay, "PassDeviceGameplay", { playerIndex: 0 }),
    },
    {
      label: "Pass device - gameplay (holder 1)",
      onPress: () =>
        go(seedPassDeviceGameplay, "PassDeviceGameplay", { playerIndex: 1 }),
    },
    {
      label: "Pass device - gameplay (holder 2)",
      onPress: () =>
        go(seedPassDeviceGameplay, "PassDeviceGameplay", { playerIndex: 2 }),
    },
    {
      label: "Vote Now - voter 0",
      onPress: () => go(seedVoteScreen, "VoteNow", { voterIndex: 0 }),
    },
    {
      label: "Vote Now - voter 1",
      onPress: () => go(seedVoteScreen, "VoteNow", { voterIndex: 1 }),
    },
    {
      label: "Vote Now - voter 2",
      onPress: () => go(seedVoteScreen, "VoteNow", { voterIndex: 2 }),
    },
    {
      label: "Results PROTOTYPE - pick",
      onPress: () => navigation.navigate("DevResultsPrototype", { type: "pick" }),
    },
    {
      label: "Results PROTOTYPE - number",
      onPress: () => navigation.navigate("DevResultsPrototype", { type: "number" }),
    },
    {
      label: "Results PROTOTYPE - rate",
      onPress: () => navigation.navigate("DevResultsPrototype", { type: "rate" }),
    },
    {
      label: "Results PROTOTYPE - input",
      onPress: () => navigation.navigate("DevResultsPrototype", { type: "input" }),
    },
    {
      label: "Results - pick (answers revealed)",
      onPress: () => go(seedResultsScreen, "Results"),
    },
    {
      label: "Results - bonus round (question hidden)",
      onPress: () => go(seedResultsBonusScreen, "Results"),
    },
    {
      label: "Results - number (answers revealed)",
      onPress: () =>
        go(() => seedResultsScreenOfType("number"), "Results"),
    },
    {
      label: "Results - number: pick who answers",
      onPress: () =>
        pickHeroes(3, 10, (ids) =>
          go(() => seedResultsScreenWithHeroes("number", ids), "Results"),
        ),
    },
    {
      label: "Results - rate (answers revealed)",
      onPress: () =>
        go(() => seedResultsScreenOfType("rate"), "Results"),
    },
    {
      label: "Results - input (answers revealed)",
      onPress: () =>
        go(() => seedResultsScreenOfType("input"), "Results"),
    },
    {
      label: "Vote Now",
      onPress: () => go(seedVoteNow, "VoteNow", { voterIndex: 0 }),
    },
    {
      label: "Vote (voter 0)",
      onPress: () => go(seedVoteScreen, "Vote", { voterIndex: 0 }),
    },
    {
      label: "Vote (voter 1)",
      onPress: () => go(seedVoteScreen, "Vote", { voterIndex: 1 }),
    },
    {
      label: "Vote (voter 2)",
      onPress: () => go(seedVoteScreen, "Vote", { voterIndex: 2 }),
    },
    {
      label: "Pre-reveal (loading)",
      onPress: () => go(seedPreReveal, "PreReveal"),
    },
    {
      label: "Reveal (win)",
      onPress: () => openHeroPicker((heroId) => go(() => seedRevealWin(heroId), "Reveal")),
    },
    {
      label: "Reveal (lose)",
      onPress: () => openHeroPicker((heroId) => go(() => seedRevealLose(heroId), "Reveal")),
    },
    {
      label: "Lives reveal (long)",
      onPress: () => go(seedLivesRevealScreen, "LivesReveal"),
    },
    {
      label: "Player death - continue",
      onPress: () =>
        openHeroPicker((heroId) =>
          go(() => seedPlayerDeathContinue(heroId), "PlayerDeath", {
            variant: "continue",
            deadPlayerId: DEV_IDS.p2,
          })
        ),
    },
    {
      label: "Player death - watch feed (auto events)",
      onPress: () =>
        go(seedPlayerDeathWatchDemo, "PlayerDeath", {
          variant: "continue",
          deadPlayerId: DEV_IDS.local,
        }),
    },
    // Every hero and outfit, ten per group (new ones appear by themselves).
    ...heroGroups.map((group, i) => ({
      label: `Hero buttons - group ${i + 1} (${group.ids.length}: ${group.names[0]} → ${group.names[group.names.length - 1]})`,
      onPress: () => go(() => seedHeroButtons(group.ids), "Vote", { voterIndex: 0 }),
    })),
    {
      label: "Online wait - spectator (eliminated, answers phase)",
      onPress: () => go(seedOnlineSpectatorQuestion, "Question", { playerIndex: 0 }),
    },
    {
      label: "Online wait - spectator (eliminated, votes phase)",
      onPress: () => go(seedOnlineSpectatorVote, "Vote", { voterIndex: 0 }),
    },
    {
      label: "Deathmatch (local setup)",
      onPress: () => go(seedDeathMatchLocal, "DeathMatch"),
    },
    {
      label: "Deathmatch (local) - pick the 2 heroes",
      onPress: () =>
        pickHeroes(2, 2, ([a, b]) =>
          go(() => seedDeathMatchLocal([a, b]), "DeathMatch"),
        ),
    },
    {
      label: "Deathmatch (online - each player's own phone)",
      onPress: () => go(seedDeathMatchOnline, "DeathMatch"),
    },
    {
      label: "Deathmatch (online) - pick the 2 heroes",
      onPress: () =>
        pickHeroes(2, 2, ([a, b]) =>
          go(() => seedDeathMatchOnline([a, b]), "DeathMatch"),
        ),
    },
    {
      label: "Deathmatch winner - single",
      onPress: () => go(seedDeathMatchWinnerSingle, "Winner"),
    },
    {
      label: "Deathmatch winner - single, pick winner + loser",
      onPress: () =>
        pickHeroes(2, 2, ([a, b]) =>
          go(() => seedDeathMatchWinnerSingle([a, b]), "Winner"),
        ),
    },
    {
      label: "Deathmatch winner - tie",
      onPress: () => go(seedDeathMatchWinnerTie, "Winner"),
    },
    {
      label: "Deathmatch winner - tie, pick the 2 heroes",
      onPress: () =>
        pickHeroes(2, 2, ([a, b]) =>
          go(() => seedDeathMatchWinnerTie([a, b]), "Winner"),
        ),
    },
    {
      label: "Winner (celebration)",
      onPress: () => openHeroPicker((heroId) => go(() => seedWinnerCelebration(heroId), "Winner")),
    },
    {
      label: "Round (normal)",
      onPress: () => go(seedRoundScreen, "Round"),
    },

  ];

  return (
    <FullBleedStack
      rootStyle={styles.root}
      backdrop={
        <ImageBackgroundWithLoadGate
          source={backgrounds.bg023}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      }
    >
      <SafeAreaView style={styles.safe} edges={["bottom", "left", "right"]}>
          <ScreenTopBar
            horizontalPadding={horizontalPadding}
            topIconSize={topIconSize}
            showBack
            onSettings={() => openUserSettings()}
            onProfile={() => navigation.navigate("Profile")}
            onBack={() => navigation.navigate("MenuPlay")}
            backAccessibilityLabel={t("back_btn")}
          />
          <ScrollView
            className="flex-1 px-4"
            contentContainerStyle={{ paddingTop: 72, paddingBottom: 32, gap: 10 }}
          >
            <CustomText variant="h5" className="text-white mt-2 mb-1">
              Multiplayer screen lab
            </CustomText>
            <CustomText variant="p-small" className="text-white/80 mb-4">
              Create - opens the real CreateGame stack (Players number, HeroPicker).
              Multiplayer rows seed a fake session (3× Silent Vanessa, LOCAL unless
              noted). No server. Use “Exit lab” on game screens to return here. Vote
              Results is a stub.
            </CustomText>

            <CustomButton
              title="Button + Background Lab"
              fullWidth
              btnSize="sm"
              fontSize="sm"
              onPress={() => navigation.navigate("DevButtonLab")}
              backgroundImage={backgrounds.bg026}
              glow
              glowColor="rgba(41,255,25,0.8)"
              shadowColor="#005f07"
            />

            {/* Demo purchases live in memory: this forgets them without restarting. */}
            <CustomButton
              title="Reset demo purchases (Premium / Maniac / heroes)"
              fullWidth
              btnSize="sm"
              fontSize="sm"
              onPress={() => {
                useDemoUnlocks.getState().resetAll();
                Alert.alert("Demo purchases cleared");
              }}
              backgroundImage={backgrounds.bg015}
              shadowColor="#2a0a0a"
            />

            {/* First-game guide: each button restarts it (even on this device) at that moment. */}
            {[
              {
                title: "First-game guide - 1. question",
                run: () =>
                  go(
                    () => seedQuestionScreenWithTexts("pick", getRandomDevQuestionPair("pick"), false),
                    "Question",
                    { playerIndex: 0 },
                  ),
              },
              { title: "First-game guide - 2. answers", run: () => go(seedResultsScreen, "Results") },
              { title: "First-game guide - 3. vote", run: () => go(seedVoteScreen, "Vote", { voterIndex: 0 }) },
              {
                // Same screen marked ONLINE, to read the online wording (no server: don't answer).
                title: "First-game guide - online question",
                run: () =>
                  go(
                    () => {
                      seedQuestionScreenWithTexts("pick", getRandomDevQuestionPair("pick"), false);
                      useGameStore.getState().set({ mode: "ONLINE" });
                    },
                    "Question",
                    { playerIndex: 0 },
                  ),
              },
            ].map((b) => (
              <CustomButton
                key={b.title}
                title={b.title}
                fullWidth
                btnSize="sm"
                fontSize="sm"
                onPress={() => {
                  resetFirstGameGuide();
                  b.run();
                }}
                backgroundImage={backgrounds.bg026}
                shadowColor="#005f07"
              />
            ))}

            {/* Bonus round: it is only revealed (and explained) on the results screen. */}
            {[
              { title: "Bonus round - results (pick)", run: () => go(seedResultsBonusScreen, "Results") },
              {
                title: "Bonus round - results (number, pick heroes)",
                run: () =>
                  pickHeroes(3, 6, (ids) => go(() => seedResultsBonusWithHeroes("number", ids), "Results")),
              },
              {
                title: "Bonus round - results (input, pick heroes)",
                run: () =>
                  pickHeroes(3, 6, (ids) => go(() => seedResultsBonusWithHeroes("input", ids), "Results")),
              },
            ].map((b) => (
              <CustomButton
                key={b.title}
                title={b.title}
                fullWidth
                btnSize="sm"
                fontSize="sm"
                onPress={b.run}
                backgroundImage={backgrounds.bg018}
                glow
                glowColor="rgba(255,204,0,1)"
                shadowColor="#834400"
              />
            ))}

            <CustomText variant="h6" className="text-white mt-4">
              Online / multiplayer
            </CustomText>
            <CustomText variant="p-small" className="text-white/80 mb-1">
              Fake room DEV42X with 5 players. Nothing connects to the relay or the
              room API; the chat is local only. Leaving resets the game store.
            </CustomText>
            {onlineRows.map((r) => (
              <View key={r.label}>
                <CustomButton
                  title={r.label}
                  fullWidth
                  btnSize="sm"
                  fontSize="sm"
                  onPress={r.onPress}
                  backgroundImage={backgrounds.bg026}
                  glow
                  glowColor="rgba(41,255,25,0.8)"
                  shadowColor="#005f07"
                />
              </View>
            ))}

            {rows.map((r) => (
              <View key={r.label}>
                <CustomButton
                  title={r.label}
                  fullWidth
                  btnSize="sm"
                  fontSize="sm"
                  onPress={r.onPress}
                  backgroundImage={backgrounds.bg015}
                  shadowColor="#2a0a0a"
                />
              </View>
            ))}
          </ScrollView>
      </SafeAreaView>
      <OnlineJoinRoomModal
        visible={joinModalVisible}
        onDismiss={() => setJoinModalVisible(false)}
        onJoined={() => setJoinModalVisible(false)}
        devPreview
      />
      {waitPreview && (
        <Pressable
          style={[StyleSheet.absoluteFill, { zIndex: 50 }]}
          onPress={() => setWaitPreview(null)}
          accessibilityLabel="Tap to close the wait preview"
        >
          <OnlineWaitPlayersOverlay
            visible
            variant={waitPreview.variant}
            messageKey={waitPreview.messageKey}
          />
        </Pressable>
      )}
      <DevHeroPickerModal
        visible={heroPickerVisible}
        onClose={handleHeroPickerClose}
        onSelect={handleHeroSelected}
      />
      <DevHeroPickerModal
        visible={multiPick !== null}
        onClose={() => {
          setMultiPick(null);
          const type = reopenPromptRef.current;
          if (type) {
            reopenPromptRef.current = null;
            setTimeout(() => setQuestionPromptType(type), 350);
          }
        }}
        onSelectMany={(ids) => multiPick?.action(ids)}
        minMany={multiPick?.min}
        maxMany={multiPick?.max}
      />

      {/* Texts for the question screen: what everyone sees and what the impostor sees. */}
      <CamSheet
        visible={questionPromptType !== null}
        onClose={() => setQuestionPromptType(null)}
        title={`Question - ${questionPromptType ?? ""}`}
        closeLabel="Close"
      >
        <View style={styles.promptField}>
          <CamText variant="subtitle">Question for everyone</CamText>
          <CamTextInput
            value={baseQuestionText}
            onChangeText={setBaseQuestionText}
            maxLength={QUESTION_TEXT_MAX}
            placeholder="Leave empty for a random one"
          />
        </View>
        <View style={styles.promptField}>
          <CamText variant="subtitle">Question for the impostor</CamText>
          <CamTextInput
            value={oddQuestionText}
            onChangeText={setOddQuestionText}
            maxLength={QUESTION_TEXT_MAX}
            placeholder="Leave empty for a random one"
          />
        </View>
        <CamButton
          title={
            questionHeroIds.length
              ? `Who answers: ${questionHeroIds.length} heroes (change)`
              : "Pick who answers"
          }
          variant="secondary"
          onPress={pickQuestionHeroes}
        />
        <View style={styles.promptRow}>
          <CamButton
            title="Open as player"
            style={styles.promptButton}
            onPress={() => openQuestionScreen(false, false)}
          />
          <CamButton
            title="Open as impostor"
            variant="light"
            style={styles.promptButton}
            onPress={() => openQuestionScreen(true, false)}
          />
        </View>
        <CamButton
          title="Skip - random questions"
          variant="secondary"
          onPress={() => openQuestionScreen(false, true)}
        />
      </CamSheet>
    </FullBleedStack>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0a0a0a" },
  safe: { flex: 1, backgroundColor: "transparent" },
  promptField: { gap: 6 },
  promptRow: { flexDirection: "row", gap: 10 },
  promptButton: { flex: 1 },
});
