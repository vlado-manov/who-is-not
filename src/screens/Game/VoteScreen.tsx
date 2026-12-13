// src/components/VoteScreen.tsx
import { resolvePlayerHero } from "../../game/resolvePlayerHero";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  ImageBackground,
  ScrollView,
  StyleSheet,
  Pressable,
  useWindowDimensions,
} from "react-native";
import AppImage from "../../components/AppImage";
import { LinearGradient } from "expo-linear-gradient";
import ImageBackgroundWithLoadGate from "../../components/ImageBackgroundWithLoadGate";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp, useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";

import { GameStackParamList } from "../../navigation/types";
import { useGameStore, Player } from "../../store/useGameStore";
import { backgrounds } from "../../../assets/backgrounds";
import CustomText from "../../components/common/CustomText";
import CustomButton from "../../components/common/CustomButton";
import { useHeroesStore } from "../../store/useHeroesStore";
import { usePreventBack } from "../../hooks/usePreventBack";
import { useGameplayMusic } from "../../hooks/useScreenMusic";
import { useMultiplayerPhaseGate } from "../../hooks/useMultiplayerPhaseGate";
import { useTranslation } from "react-i18next";
import { GameMode } from "../../api/analytics";
import { sendPlayerReady } from "../../api/multiplayerSync";
import { sendMultiplayerRelay } from "../../api/multiplayerRelay";
import { mpPhaseVotes, VOTE_CAST_MESSAGE_TYPE } from "../../constants/onlineLobby";
import OnlineWaitPlayersOverlay from "../../components/online/OnlineWaitPlayersOverlay";
import { reportMultiplayerDiagnostic } from "../../utils/multiplayerDiagnostics";
import type { ViewInstance } from "react-native";
import GameCoach from "../../components/game/GameCoach";
import { BlurTargetView } from "expo-blur";
import { useFirstGameGuide } from "../../game/useFirstGameGuide";
import { createScaledStyles, useScale, scaleOnce } from "../../utils/scale";
import TabletSplit from "../../components/common/TabletSplit";

type R = RouteProp<GameStackParamList, "Vote">;
type Nav = StackNavigationProp<GameStackParamList, "Vote">;

const VoteScreen = () => {
  const { t } = useTranslation();
  const { voterIndex } = useRoute<R>().params;
  const navigation = useNavigation<Nav>();
  usePreventBack();
  useGameplayMusic();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { sz } = useScale();
  const isTablet = Math.min(windowWidth, windowHeight) >= 768;
  const isLandscapeTablet = isTablet && windowWidth > windowHeight;
  /** Visible height of the page scroll (landscape: the split gets exactly this). */
  const [scrollViewH, setScrollViewH] = useState(0);
  // Landscape tablets: plate left, vote grid right (3 columns in the half-width
  // pane). Portrait tablets stack like phones with a wide column.
  // Same grid as the Question screen pick: 3 per row on a portrait iPad,
  // 2 (and bigger) on a landscape one.
  const numCols = isTablet && !isLandscapeTablet ? 3 : 2;
  const splitW = windowWidth * 0.92 - sz(24);
  const paneW = isLandscapeTablet ? (splitW * 1.1) / 2.1 : 0;
  const tabletAvatar = isLandscapeTablet
    ? Math.min(sz(230), (paneW / numCols) * 0.82)
    : undefined;

  const players = useGameStore((s) => s.players);
  const oddOneId = useGameStore((s) => s.oddOneId);
  const round = useGameStore((s) => s.round);
  const mode = useGameStore((s) => s.mode) as GameMode;
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const lives = useGameStore((s) => s.lives);
  const activeRoundNumber = (round ?? 0) + 1;
  const votesPhase = mpPhaseVotes(activeRoundNumber);
  const heroes = useHeroesStore((s) => s.heroes);
  const setVote = useGameStore((s) => s.setVote);
  const [waitingVotesSync, setWaitingVotesSync] = useState(false);
  const [selectedVoteId, setSelectedVoteId] = useState<string | null>(null);

  useMultiplayerPhaseGate({
    enabled: mode === "ONLINE" && waitingVotesSync,
    phase: votesPhase,
    onReady: () => {
      setWaitingVotesSync(false);
      // Let last vote_cast reach all devices before reveal (relay order vs phase_ready).
      setTimeout(() => navigation.replace("PreReveal"), 100);
    },
  });

  const voter =
    mode === "ONLINE"
      ? players.find((p) => p.id === onlinePlayerId) ?? players[voterIndex]
      : players[voterIndex];
  const isImposterVoter = Boolean(voter && oddOneId && voter.id === oddOneId);

  const otherPlayers = useMemo(
    () => (voter ? players.filter((p) => p.id !== voter.id) : []),
    [players, voter?.id]
  );

  const isEliminatedSpectator =
    mode === "ONLINE" &&
    onlinePlayerId != null &&
    lives[onlinePlayerId] != null &&
    lives[onlinePlayerId] <= 0;

  useEffect(() => {
    if (mode !== "ONLINE") return;
    if (onlinePlayerId && voter?.id === onlinePlayerId) return;
    reportMultiplayerDiagnostic("vote_screen_player_mismatch", {
      onlinePlayerId: onlinePlayerId ?? null,
      voterId: voter?.id ?? null,
      routeVoterIndex: voterIndex,
      playersCount: players.length,
    });
  }, [mode, onlinePlayerId, players.length, voter?.id, voterIndex]);

  const specVoteReadyRef = useRef(false);
  useEffect(() => {
    specVoteReadyRef.current = false;
  }, [votesPhase]);

  useEffect(() => {
    if (!isEliminatedSpectator || !voter || specVoteReadyRef.current) return;
    specVoteReadyRef.current = true;
    const voterId = onlinePlayerId ?? voter.id;
    const targetId =
      voter.id === oddOneId
        ? otherPlayers[0]?.id ??
          players.find((p) => p.id !== voter.id)?.id ??
          oddOneId ??
          voter.id
        : oddOneId ?? voter.id;
    setVote(voterId, targetId);
    sendMultiplayerRelay({ type: VOTE_CAST_MESSAGE_TYPE, targetId });
    setWaitingVotesSync(true);
    sendPlayerReady(votesPhase);
    reportMultiplayerDiagnostic("vote_auto_cast_spectator", {
      voterId,
      targetId,
      votesPhase,
    });
  }, [
    isEliminatedSpectator,
    onlinePlayerId,
    oddOneId,
    otherPlayers,
    players,
    setVote,
    voter,
    votesPhase,
  ]);

  // First-game guide: party — every voter once; online — on each player's own phone.
  const guideGridRef = useRef<ViewInstance>(null);
  /** What the guide blurs on Android (iOS blurs what is behind it anyway). */
  const guideBlurRef = useRef<ViewInstance>(null);
  const [guideReady, setGuideReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setGuideReady(true), 500);
    return () => clearTimeout(id);
  }, []);
  const guide = useFirstGameGuide(
    "vote",
    guideReady,
    mode === "ONLINE" ? undefined : players[voterIndex]?.id,
  );

  const playerRows = useMemo<Player[][]>(() => {
    const rows: Player[][] = [];
    for (let i = 0; i < otherPlayers.length; i += numCols) {
      rows.push(otherPlayers.slice(i, i + numCols));
    }
    return rows;
  }, [otherPlayers, numCols]);

  useEffect(() => {
    if (mode === "ONLINE") return;
    if (!voter) {
      navigation.replace("PreReveal" as never);
    }
  }, [voter, navigation, mode]);

  if (!voter) {
    return null;
  }

  if (isEliminatedSpectator) {
    return (
      <SafeAreaView className="flex-1 bg-primary-700" edges={["right", "left"]}>
        <OnlineWaitPlayersOverlay visible={mode === "ONLINE" && waitingVotesSync} />
      </SafeAreaView>
    );
  }

  const handleSelectVote = (targetId: string) => {
    setSelectedVoteId(targetId);
  };

  const confirmVote = () => {
    if (!selectedVoteId) return;
    const targetId = selectedVoteId;
    const voterId =
      mode === "ONLINE" && onlinePlayerId ? onlinePlayerId : voter.id;
    setVote(voterId, targetId);

    if (mode === "ONLINE") {
      sendMultiplayerRelay({ type: VOTE_CAST_MESSAGE_TYPE, targetId });
      setWaitingVotesSync(true);
      sendPlayerReady(votesPhase);
      reportMultiplayerDiagnostic("vote_cast_local", {
        voterId,
        targetId,
        votesPhase,
      });
      return;
    }

    const isLast = voterIndex >= players.length - 1;
    if (!isLast) {
      // replace keeps the vote stack flat — old Vote/VoteNow instances unmount
      navigation.replace("VoteNow", {
        voterIndex: voterIndex + 1,
      });
    } else {
      navigation.replace("PreReveal");
    }
  };

  return (
    <View style={{ flex: 1 }}>
    <BlurTargetView ref={guideBlurRef} style={{ flex: 1 }}>
    <SafeAreaView className="flex-1" edges={["right", "left"]}>
      <ImageBackgroundWithLoadGate
        source={isLandscapeTablet ? backgrounds.bg023t : backgrounds.bg023}
        style={{ flex: 1 }}
        resizeMode="cover"
      >
        <View style={{ flex: 1 }}>
          <ScrollView
            // Landscape iPad: the question stays put on the left, only the
            // players grid on the right scrolls.
            scrollEnabled={!isLandscapeTablet}
            onLayout={(e) => setScrollViewH(e.nativeEvent.layout.height)}
            contentContainerStyle={{
              paddingTop: isLandscapeTablet ? 0 : scaleOnce(96),
              // Tablets: the confirm bar floats over a fixed reserved space,
              // so picking a vote never pushes the content up.
              paddingBottom: isLandscapeTablet
                ? 0
                : isTablet
                ? sz(150) + insets.bottom
                : selectedVoteId
                  ? 140
                  : 96,
              flexGrow: 1,
              justifyContent: isTablet ? "center" : "space-between",
              alignItems: "center",
            }}
          >
            <View
              style={[
                { width: "100%" },
                isTablet && { maxWidth: isLandscapeTablet ? windowWidth * 0.92 : sz(600) },
                // A definite height: the grid scrolls inside the right pane and
                // the question centres on the screen.
                isLandscapeTablet && { height: scrollViewH || windowHeight },
              ]}
            >
            <TabletSplit
              scrollRight={isLandscapeTablet}
              rightContentStyle={
                isLandscapeTablet
                  ? { paddingTop: scaleOnce(96), paddingBottom: sz(150) + insets.bottom }
                  : undefined
              }
              left={
            <>
            {/* QUESTION WINDOW */}
            <View style={{ paddingHorizontal: scaleOnce(24) }}>
              <View style={styles.namePlateShadow}>
                <ImageBackground
                  source={backgrounds.bg005}
                  resizeMode="stretch"
                  imageStyle={{ borderRadius: scaleOnce(18) }}
                  style={styles.namePlate}
                >
                  <CustomText
                    variant="p"
                    className="text-center"
                    textColor={isImposterVoter ? "#b91c1c" : "#762a05"}
                    sizeDelta={2}
                    style={{ fontFamily: "Tektur-SemiBold" }}
                  >
                    {isImposterVoter
                      ? t("vote_imposter_blend_cast")
                      : t("vote_cast_your_vote")}
                  </CustomText>

                  <View style={styles.nameDivider} />

                  <CustomText
                    variant="h6-headline"
                    className="text-center"
                    textColor={isImposterVoter ? "#b91c1c" : "#592410"}
                    sizeDelta={10}
                    style={{ fontFamily: "SofiaSansExtraCondensed-SemiBold" }}
                  >
                    {isImposterVoter
                      ? t("vote_imposter_blend_headline")
                      : t("vote_who_is_not")}
                  </CustomText>

                  <View style={styles.nameDivider} />

                  <CustomText
                    variant="p-small"
                    className="text-center"
                    textColor={isImposterVoter ? "#c62828" : "#762a05"}
                    sizeDelta={2}
                    style={{ fontFamily: "Onest-SemiBold" }}
                  >
                    {isImposterVoter
                      ? t("vote_imposter_blend_hint")
                      : t("vote_pick_imposter")}
                  </CustomText>
                </ImageBackground>
              </View>
            </View>
            </>
              }
              right={
            <>
            {/* PLAYERS GRID */}
            <View ref={guideGridRef} className="px-6 mt-20" style={isLandscapeTablet ? { marginTop: 0 } : undefined}>
              {playerRows.map((row, rowIndex) => (
                <View key={`row-${rowIndex}`} style={styles.row}>
                  {row.map((player) => {
                    const character = resolvePlayerHero(heroes, player);
                    const isSelected = selectedVoteId === player.id;
                    const isDimmed = !!selectedVoteId && !isSelected;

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
                          onPress={() => handleSelectVote(player.id)}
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
                                colors={["#ff2d2d", "#7f0000"]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={[
                                  StyleSheet.absoluteFill,
                                  { borderRadius: tabletAvatar ? tabletAvatar / 2 + 2 : scaleOnce(83) },
                                ]}
                              />
                            )}
                            {character?.profileImage && (
                              <AppImage
                                source={character.profileImage}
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
                          btnSize={isLandscapeTablet ? "sm" : "xs"}
                          fontSize={isLandscapeTablet ? "md" : "sm"}
                          glow
                          fullWidth
                          buttonClassName="-mt-4"
                          onPress={() => handleSelectVote(player.id)}
                          backgroundImage={isSelected ? backgrounds.bg015 : backgrounds.bg018}
                          glowColor={isSelected ? "rgba(255,50,50,0.6)" : "rgba(255,204,0,1)"}
                          glowIntensity={isSelected ? 14 : 8}
                          shadowColor={isSelected ? "#1a0000" : "#834400"}
                          borderColor={isSelected ? "rgba(255,60,60,0.9)" : undefined}
                          borderWidth={isSelected ? 2 : undefined}
                        />
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
            </>
              }
            />

            </View>
          </ScrollView>

          {/* CONFIRM button — fixed below scroll */}
          {selectedVoteId && (
            <View
              style={[
                styles.confirmBar,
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
                onPress={confirmVote}
                backgroundImage={backgrounds.bg026}
                glow
                glowColor="rgba(41,255,25,0.8)"
                shadowColor="#005f07"
                horizontalPadding={48}
                fullWidth
              />
            </View>
          )}
        </View>
      </ImageBackgroundWithLoadGate>
      <OnlineWaitPlayersOverlay
        visible={mode === "ONLINE" && waitingVotesSync}
        variant="popup"
      />
    </SafeAreaView>
    </BlurTargetView>
      {guide.visible && (
        <GameCoach
          blurTarget={guideBlurRef}
          steps={[
            { target: guideGridRef, title: t("guide_vote_title"), body: t("guide_vote_body") },
            // How the votes decide who loses a life (applyRoundLives).
            { title: t("guide_vote_rule_title"), body: t("guide_vote_rule_body") },
          ]}
          onDone={guide.done}
          onSkip={guide.skip}
        />
      )}
    </View>
  );
};

export default VoteScreen;

/* -------------------------------------------------------------------------- */
/* STYLES */
/* -------------------------------------------------------------------------- */

const styles = createScaledStyles({
  row: {
    flexDirection: "row",
    marginBottom: 40,
    width: "100%",
  },
  cell: {
    width: "50%",
    paddingHorizontal: 16,
    alignItems: "center",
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
  confirmBar: {
    paddingHorizontal: 24,
    paddingTop: 8,
  },
  avatarImage: {
    width: 164,
    height: 164,
  },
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
});
