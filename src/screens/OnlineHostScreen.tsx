import {
  useCallback,
  useEffect,
  Fragment,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Animated,
  Easing,
  Share,
  Pressable,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import * as Clipboard from "expo-clipboard";
import { SafeAreaView } from "react-native-safe-area-context";
import FullBleedStack from "../components/FullBleedStack";
import CustomText from "../components/common/CustomText";
import CustomButton from "../components/common/CustomButton";
import { backgrounds } from "../../assets/backgrounds";
import { useTranslation } from "react-i18next";
import i18n, { normalizeLanguage } from "../i18n";
import AudioManager from "../utils/audioManager";
import VideoCallTip from "../components/game/VideoCallTip";
import { useVideoCallTip } from "../game/useVideoCallTip";
import { CreateGameStackParamList } from "../navigation/types";
import {
  createMultiplayerRoom,
  getMultiplayerRoomMetadata,
  hostSetMultiplayerCapacity,
  hostCloseMultiplayerRoom,
} from "../api/multiplayer";
import {
  connectMultiplayerRelay,
  disconnectMultiplayerRelay,
  sendMultiplayerRelay,
  subscribeMultiplayerConnection,
} from "../api/multiplayerRelay";
import { useGameStore } from "../store/useGameStore";
import { createOpaquePlayerId } from "../utils/opaquePlayerId";
import {
  LOBBY_START_MESSAGE_TYPE,
  MIN_ONLINE_PLAYERS,
} from "../constants/onlineLobby";
import ImageBackgroundWithLoadGate from "../components/ImageBackgroundWithLoadGate";
import WarmBubblesOverlay from "../components/WarmBubblesOverlay";
import AnimatedLogoHero from "../components/AnimatedLogoHero";
import {
  LOGO_LIFT,
  SHEET_GAP,
  SHEET_RADIUS,
  SheetTopRow,
} from "../components/LogoSheetLayout";
import LightPlate from "../components/cam/LightPlate";
import { UiStyleProvider } from "../context/UiStyleContext";
import { TTL } from "../constants/tiktokTheme";
import { useUserSettingsSheet } from "../context/UserSettingsModalContext";
import { useResponsive } from "../utils/responsive";
import { goBackFromCreateGameToMenu } from "../navigation/goBackFromCreateGameToMenu";
import {
  MaterialCommunityIcons,
  Feather,
  FontAwesome,
} from "@expo/vector-icons";
import { fetchQuestionPacks, type QuestionPackDto } from "../api/questions";
import {
  fetchFriends,
  inviteFriendToGame,
  type FriendItem,
} from "../api/friends";
import Round1TransitionOverlay from "../components/Round1TransitionOverlay";
import { game_images } from "../../assets/images";
import { useAuthStore } from "../store/useUserStore";
import { usePlateModalCardWidth } from "../components/modals/usePlateModalCardWidth";
import { useEntitlements, useRefreshEntitlementsOnMount } from "../store/useEntitlements";
import {
  onlineCapacityBase,
  onlineRoomMax,
  PLAYER_LIMITS,
  type LockReason,
} from "../game/playerLimits";
import PlayerLimitSheet from "../components/premium/PlayerLimitSheet";
import { createScaledStyles, useScale, scaleOnce } from "../utils/scale";
import {
  DEV_PREVIEW_ROOM_CODE,
  exitDevPreview,
  isDevPreviewSession,
} from "../dev/devOnlinePreview";

type Nav = StackNavigationProp<CreateGameStackParamList, "OnlineHost">;

type ConnState = "idle" | "connecting" | "open" | "closed" | "error";
const REQUIRED_START_PLAYERS = Math.max(MIN_ONLINE_PLAYERS, 3);
const LIVES_OPTIONS = [3, 5] as const;
const TIME_OPTIONS = [30, 60, 90, 120, 180, 240, 480, 960] as const;

const isMainPack = (slug: string) => slug === "main" || slug === "main-pack";

export default function OnlineHostScreen() {
  const { t, i18n } = useTranslation();
  // Lab preview (seeded dev_ session): room already "created", no API / relay calls.
  const devPreview = useMemo(() => isDevPreviewSession(), []);
  const { sz } = useScale();
  const {
    horizontalPadding,
    topIconSize,
    logo,
    storeIconOverlay,
    logoBlockMarginTop,
    isTablet,
  } = useResponsive();
  const plateModalWidth = usePlateModalCardWidth();
  const { settings, updateSettings } = useAuthStore();
  const userId = useAuthStore((s) => s.user.id);
  // Merged with a demo purchase this session (see useEntitlements).
  const { isPremium, tier, hasOnlinePerk } = useEntitlements();
  useRefreshEntitlementsOnMount();
  // Places: 6 (10 with Premium), +1 per player bringing a perk, never above 10.
  const capacityBase = onlineCapacityBase(tier);
  const [capacity, setCapacity] = useState(
    tier === "EXPERT"
      ? PLAYER_LIMITS.online.maniac
      : Math.min(PLAYER_LIMITS.online.max, capacityBase + (hasOnlinePerk ? 1 : 0)),
  );
  const [lockedSlot, setLockedSlot] = useState<LockReason | null>(null);
  const navigation = useNavigation<Nav>();
  const { openUserSettings } = useUserSettingsSheet();
  const applyOnlinePartySession = useGameStore(
    (s) => s.applyOnlinePartySession,
  );
  const prepareOnlineGameFromLobby = useGameStore(
    (s) => s.prepareOnlineGameFromLobby,
  );
  const setOnlineSessionLanguage = useGameStore(
    (s) => s.setOnlineSessionLanguage,
  );

  const hostPlayerId = useMemo(() => createOpaquePlayerId("host"), []);

  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState<string | null>(
    devPreview ? DEV_PREVIEW_ROOM_CODE : null,
  );
  const [wsToken, setWsToken] = useState<string | null>(null);
  const [hostSecret, setHostSecret] = useState<string | null>(
    devPreview ? "dev" : null,
  );
  const [conn, setConn] = useState<ConnState>(devPreview ? "open" : "idle");
  const videoTip = useVideoCallTip((!!joinCode && conn === "open") || devPreview);
  const [participantCount, setParticipantCount] = useState(devPreview ? 4 : 0);
  const gameSettings = useGameStore((s) => s.gameSettings);
  const setGameSettings = useGameStore((s) => s.setGameSettings);
  const [selectedLives, setSelectedLives] = useState<3 | 5>(
    gameSettings?.livesPerPlayer ?? 3,
  );
  const [selectedSec, setSelectedSec] = useState<number>(
    gameSettings?.discussionSeconds ?? 120,
  );
  const [availablePacks, setAvailablePacks] = useState<QuestionPackDto[]>([]);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(
    gameSettings?.selectedPacks ?? ["main"],
  );
  const [packsLoading, setPacksLoading] = useState(true);
  const [openTimeDropdown, setOpenTimeDropdown] = useState(false);
  const settingsOpacity = useRef(new Animated.Value(1)).current;
  const settingsTranslateY = useRef(new Animated.Value(0)).current;
  const roomOpacity = useRef(new Animated.Value(devPreview ? 1 : 0)).current;
  const roomTranslateY = useRef(new Animated.Value(devPreview ? 0 : 22)).current;
  const playersPulse = useRef(new Animated.Value(1)).current;
  const startCtaOpacity = useRef(new Animated.Value(0)).current;
  const startCtaScale = useRef(new Animated.Value(0.8)).current;
  const prevCountRef = useRef(1);
  const [copyToastVisible, setCopyToastVisible] = useState(false);
  const copyToastOpacity = useRef(new Animated.Value(0)).current;
  const [friendsForInvite, setFriendsForInvite] = useState<FriendItem[]>([]);
  const [invitedFriendIds, setInvitedFriendIds] = useState<Set<string>>(
    new Set(),
  );

  const showCopyToast = useCallback(() => {
    setCopyToastVisible(true);
    copyToastOpacity.setValue(0);
    Animated.sequence([
      Animated.timing(copyToastOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.delay(1700),
      Animated.timing(copyToastOpacity, {
        toValue: 0,
        duration: 260,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setCopyToastVisible(false);
    });
  }, [copyToastOpacity]);

  const [showLeaveRoomModal, setShowLeaveRoomModal] = useState(false);
  const [showRoomEndedModal, setShowRoomEndedModal] = useState(false);
  const [showStartTransition, setShowStartTransition] = useState(false);
  const startGameAfterTransitionRef = useRef<(() => void) | null>(null);
  /** Animated slots for the largest room (a Maniac host's 18). */
  const SLOT_MAX = PLAYER_LIMITS.online.maniac;
  /** Places shown in this lobby: 10, or 18 for a Maniac host. */
  const roomMax = onlineRoomMax(tier);
  const slotScale = useRef(
    Array.from({ length: SLOT_MAX }, () => new Animated.Value(1)),
  ).current;
  const slotGlow = useRef(
    Array.from({ length: SLOT_MAX }, () => new Animated.Value(0)),
  ).current;

  const goBackToMenu = useCallback(() => {
    goBackFromCreateGameToMenu(navigation, {
      beforePop: () => disconnectMultiplayerRelay(),
    });
  }, [navigation]);

  const formatDiscussionLabel = useCallback((seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }, []);

  const selectedDiscussionLabel = useMemo(
    () => formatDiscussionLabel(selectedSec),
    [formatDiscussionLabel, selectedSec],
  );

  const logoSource = useMemo(() => {
    const sound = settings.soundEnabled ? "MusicOn" : "MusicOff";
    switch (i18n.language) {
      case "fr":
        return game_images[`logoFr${sound}`];
      case "es":
        return game_images[`logoEs${sound}`];
      case "bg":
        return game_images[`logoBg${sound}`];
      default:
        return game_images[`logo${sound}`];
    }
  }, [i18n.language, settings.soundEnabled]);

  const toggleSound = useCallback(() => {
    const next = !settings.soundEnabled;
    updateSettings({ soundEnabled: next });
    AudioManager.setSoundEnabled(next);
  }, [settings.soundEnabled, updateSettings]);

  useEffect(() => {
    if (devPreview) {
      setPacksLoading(false);
      return;
    }
    let cancelled = false;
    fetchQuestionPacks({ userId })
      .then((packs) => {
        if (cancelled) return;
        const accessible = packs.filter(
          (p) => isMainPack(p.slug) || p.isFree === true || isPremium,
        );
        setAvailablePacks(accessible);
        setSelectedSlugs((prev) => {
          if (accessible.length === 0) return prev;
          const valid = prev.filter((s) =>
            accessible.some((p) => p.slug === s),
          );
          if (valid.length > 0) return valid;
          const main = accessible.find((p) => isMainPack(p.slug));
          return [main?.slug ?? accessible[0].slug];
        });
      })
      .catch(() => {
        if (!cancelled) setAvailablePacks([]);
      })
      .then(() => {
        if (!cancelled) setPacksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gameSettings?.selectedPacks, userId, isPremium]);

  const handleCreateRoom = useCallback(async () => {
    setCreateError(null);
    const mainSlug = availablePacks.find((p) => isMainPack(p.slug))?.slug;
    const finalPacks =
      selectedSlugs.length > 0
        ? selectedSlugs
        : [mainSlug ?? availablePacks[0]?.slug ?? "main"].filter(Boolean);
    if (finalPacks.length === 0) {
      setCreateError(t("no_packs_available") || "No question packs available.");
      return;
    }
    setCreating(true);
    try {
      setGameSettings({
        discussionSeconds: selectedSec,
        selectedPacks: finalPacks,
        livesPerPlayer: selectedLives,
      });
      const res = await createMultiplayerRoom({
        hostPlayerId,
        capacityBase,
        hostHasPerk: hasOnlinePerk,
      });
      // What the room was created with; later changes are re-sent from here.
      sentCapacityRef.current = `${capacityBase}:${hasOnlinePerk}`;
      if (typeof res.capacity === "number") setCapacity(res.capacity);
      setJoinCode(res.joinCode);
      setWsToken(res.wsToken);
      setHostSecret(res.hostSecret);
      applyOnlinePartySession({
        roomId: res.roomId,
        joinCode: res.joinCode,
        hostSecret: res.hostSecret,
        wsToken: res.wsToken,
        playerId: hostPlayerId,
        isHost: true,
      });
      setParticipantCount(1);
      Animated.parallel([
        Animated.timing(settingsOpacity, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(settingsTranslateY, {
          toValue: -18,
          duration: 240,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        Animated.parallel([
          Animated.timing(roomOpacity, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }),
          Animated.spring(roomTranslateY, {
            toValue: 0,
            friction: 7,
            tension: 120,
            useNativeDriver: true,
          }),
        ]).start();
      });
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message?: string }).message)
          : t("online_error_generic");
      setCreateError(msg);
    } finally {
      setCreating(false);
    }
  }, [
    applyOnlinePartySession,
    hostPlayerId,
    t,
    selectedLives,
    selectedSec,
    selectedSlugs,
    setGameSettings,
    availablePacks,
    settingsOpacity,
    settingsTranslateY,
    roomOpacity,
    roomTranslateY,
    capacityBase,
    hasOnlinePerk,
  ]);

  useEffect(() => {
    if (!wsToken) return;
    connectMultiplayerRelay(wsToken);
    const unsub = subscribeMultiplayerConnection((state) => {
      if (state === "open") setConn("open");
      else if (state === "connecting") setConn("connecting");
      else if (state === "error") setConn("error");
      else setConn("closed");
    });
    return unsub;
  }, [wsToken]);

  // Membership bought (or ended) while the room is open: new base for its places.
  const sentCapacityRef = useRef<string | null>(null);
  useEffect(() => {
    if (!joinCode || !hostSecret) return;
    const key = `${capacityBase}:${hasOnlinePerk}`;
    if (devPreview || sentCapacityRef.current === key) return;
    sentCapacityRef.current = key;
    void hostSetMultiplayerCapacity(joinCode, {
      hostPlayerId,
      hostSecret,
      capacityBase,
      hostHasPerk: hasOnlinePerk,
    })
      .then((r) => setCapacity(r.capacity))
      .catch(() => {});
  }, [joinCode, hostSecret, hostPlayerId, capacityBase, hasOnlinePerk]);

  useEffect(() => {
    if (!joinCode || devPreview) return;
    const tick = () => {
      void getMultiplayerRoomMetadata(joinCode)
        .then((m) => {
          setParticipantCount(m.participantCount);
          if (typeof m.capacity === "number") setCapacity(m.capacity);
          if (m.status === "ENDED") {
            setShowRoomEndedModal(true);
          }
        })
        .catch(() => {});
    };
    tick();
    const id = setInterval(tick, 2000);
    return () => clearInterval(id);
  }, [joinCode]);

  useEffect(() => {
    if (!joinCode) return;
    if (participantCount > prevCountRef.current) {
      playersPulse.setValue(0.88);
      Animated.spring(playersPulse, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }).start();
      const idx = participantCount - 1;
      if (idx >= 0 && idx < SLOT_MAX) {
        slotScale[idx].setValue(0.82);
        Animated.spring(slotScale[idx], {
          toValue: 1,
          friction: 4,
          tension: 200,
          useNativeDriver: true,
        }).start();
        slotGlow[idx].setValue(0);
        Animated.sequence([
          Animated.timing(slotGlow[idx], {
            toValue: 1,
            duration: 180,
            useNativeDriver: false,
          }),
          Animated.timing(slotGlow[idx], {
            toValue: 0,
            duration: 900,
            useNativeDriver: false,
          }),
        ]).start();
      }
    }
    prevCountRef.current = participantCount;
  }, [participantCount, joinCode, playersPulse, slotGlow, slotScale]);

  const canStartGame =
    !!joinCode && participantCount >= REQUIRED_START_PLAYERS && conn === "open";

  useEffect(() => {
    if (!joinCode) return;
    if (canStartGame) {
      Animated.parallel([
        Animated.timing(startCtaOpacity, {
          toValue: 1,
          duration: 260,
          useNativeDriver: true,
        }),
        Animated.spring(startCtaScale, {
          toValue: 1,
          friction: 5,
          tension: 130,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      startCtaOpacity.setValue(0);
      startCtaScale.setValue(0.8);
    }
  }, [canStartGame, joinCode, startCtaOpacity, startCtaScale]);

  const handleStartGame = useCallback(async () => {
    if (!joinCode) return;
    AudioManager.playButtonClick();
    if (devPreview) {
      Alert.alert("Lab preview", "Starting the game is disabled here.");
      return;
    }
    let count = participantCount;
    try {
      const meta = await getMultiplayerRoomMetadata(joinCode);
      if (meta.status === "ENDED") {
        setShowRoomEndedModal(true);
        return;
      }
      count = meta.participantCount;
      setParticipantCount(count);
    } catch {
      Alert.alert(t("required_alert_title"), t("online_error_generic"));
      return;
    }
    if (count < REQUIRED_START_PLAYERS) {
      Alert.alert(
        t("required_alert_title"),
        t("online_need_more_players", { min: REQUIRED_START_PLAYERS }),
      );
      return;
    }
    const sessionLang = normalizeLanguage(i18n.language) ?? "en";
    // Maniac Package host: everyone in the room may pick any hero.
    const allHeroes = tier === "EXPERT";
    startGameAfterTransitionRef.current = () => {
      setOnlineSessionLanguage(sessionLang);
      prepareOnlineGameFromLobby(count);
      useGameStore.getState().setOnlineAllHeroes(allHeroes);
      sendMultiplayerRelay({
        type: LOBBY_START_MESSAGE_TYPE,
        playerCount: count,
        language: sessionLang,
        allHeroes,
      });
      navigation.navigate("HeroPicker", { index: 1 });
    };
    setShowStartTransition(true);
  }, [
    joinCode,
    participantCount,
    navigation,
    prepareOnlineGameFromLobby,
    setOnlineSessionLanguage,
    t,
    tier,
  ]);

  const copyCode = useCallback(async () => {
    if (!joinCode) return;
    await Clipboard.setStringAsync(joinCode);
    AudioManager.playButtonClick();
    showCopyToast();
  }, [joinCode, showCopyToast]);

  const shareCode = useCallback(async () => {
    if (!joinCode) return;
    AudioManager.playButtonClick();
    const message = t("online_share_room_message", {
      defaultValue: "Join my room with code: {{code}}",
      code: joinCode,
    });
    try {
      await Share.share({ message, title: t("online_room_code_label") });
    } catch {
      await Clipboard.setStringAsync(joinCode);
      showCopyToast();
    }
  }, [joinCode, showCopyToast, t]);

  const connLabel =
    conn === "open"
      ? t("online_ws_connected")
      : conn === "connecting"
        ? t("online_ws_connecting")
        : conn === "error"
          ? t("online_ws_error")
          : t("online_ws_disconnected");

  const onBackPress = useCallback(() => {
    if (devPreview) {
      exitDevPreview(navigation);
      return;
    }
    if (joinCode && hostSecret) {
      setShowLeaveRoomModal(true);
    } else {
      goBackToMenu();
    }
  }, [joinCode, hostSecret, goBackToMenu, devPreview, navigation]);

  const confirmLeaveAndCloseRoom = useCallback(async () => {
    if (!joinCode || !hostSecret) return;
    try {
      await hostCloseMultiplayerRoom(joinCode, { hostPlayerId, hostSecret });
    } catch {
      /* still leave */
    }
    setShowLeaveRoomModal(false);
    disconnectMultiplayerRelay();
    goBackFromCreateGameToMenu(navigation, { beforePop: () => {} });
  }, [joinCode, hostSecret, hostPlayerId, navigation]);

  const dismissRoomEndedAndExit = useCallback(() => {
    setShowRoomEndedModal(false);
    disconnectMultiplayerRelay();
    goBackFromCreateGameToMenu(navigation, { beforePop: () => {} });
  }, [navigation]);

  const onStartTransitionDone = useCallback(() => {
    setShowStartTransition(false);
    startGameAfterTransitionRef.current?.();
    startGameAfterTransitionRef.current = null;
  }, []);

  useEffect(() => {
    if (!joinCode || !userId || devPreview) return;
    fetchFriends(userId)
      .then((data) => setFriendsForInvite(data.items))
      .catch(() => {});
  }, [joinCode, userId]);

  const handleInviteFriend = useCallback(
    async (friendshipId: string) => {
      if (!joinCode || invitedFriendIds.has(friendshipId)) return;
      try {
        await inviteFriendToGame(userId, friendshipId, joinCode);
        setInvitedFriendIds((prev) => new Set([...prev, friendshipId]));
      } catch {
        /* best-effort */
      }
    },
    [joinCode, userId, invitedFriendIds],
  );

  return (
    <FullBleedStack
      rootStyle={styles.root}
      backdrop={
        <ImageBackgroundWithLoadGate
          source={backgrounds.bg027}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        >
          <WarmBubblesOverlay variant="normal" />
        </ImageBackgroundWithLoadGate>
      }
    >
      <UiStyleProvider value="tiktokLight">
        <SafeAreaView style={styles.safe} edges={["left", "right"]}>
          <ScrollView
            removeClippedSubviews={false}
            contentContainerStyle={{
              flexGrow: 1,
              alignItems: isTablet ? "center" : undefined,
            }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={[styles.column, isTablet && { maxWidth: sz(560) }]}>
              <View
                style={{
                  paddingHorizontal: horizontalPadding,
                  alignItems: "center",
                }}
              >
                <AnimatedLogoHero
                  logoSource={logoSource}
                  overlaySource={game_images.menuPlayIcon}
                  logoWidth={logo.width}
                  logoHeight={logo.height}
                  overlayLayout={storeIconOverlay}
                  marginTop={Math.max(0, logoBlockMarginTop - sz(LOGO_LIFT))}
                  onPress={toggleSound}
                />
              </View>

              {/* The options sit in a white sheet under the logo, down to the bottom. */}
              <View style={styles.sheet}>
                <SheetTopRow
                  helpMode="online"
                  onInfo={videoTip.reopen}
                  infoLabel={t("vct_info_label")}
                  onBack={onBackPress}
                  backLabel={t("back_btn")}
                  title={
                    joinCode ? t("online_room_code_label") : t("game_settings")
                  }
                />
                {!joinCode ? (
                  <Animated.View
                    style={{
                      opacity: settingsOpacity,
                      transform: [{ translateY: settingsTranslateY }],
                    }}
                    className="gap-4 w-full items-stretch"
                  >
                    <View style={styles.modalWrap}>
                      <View style={styles.namePlateShadow}>
                        <LightPlate
                          source={backgrounds.bg005}
                          resizeMode="stretch"
                          imageStyle={{ borderRadius: scaleOnce(18) }}
                          style={styles.namePlate}
                        >
                          <View style={styles.namePlateContent}>
                            <View style={styles.settingsSection}>
                              <CustomText
                                variant="h6"
                                className="text-center mb-2"
                                textColor={TTL.text}
                              >
                                {t("lives_per_player")}
                              </CustomText>
                              <View style={styles.livesRow}>
                                {LIVES_OPTIONS.map((l) => (
                                  <Pressable
                                    key={l}
                                    onPress={() => {
                                      AudioManager.playButtonClick();
                                      setSelectedLives(l);
                                    }}
                                    style={[
                                      styles.livesOption,
                                      selectedLives === l &&
                                        styles.livesOptionSelected,
                                    ]}
                                  >
                                    <CustomText
                                      variant="p"
                                      textColor={
                                        selectedLives === l ? TTL.bg : TTL.text
                                      }
                                    >
                                      {String(l)}
                                    </CustomText>
                                  </Pressable>
                                ))}
                              </View>
                            </View>
                            <View style={styles.nameDivider} />
                            <View style={styles.settingsSection}>
                              <CustomText
                                variant="h6"
                                className="text-center mb-2"
                                textColor={TTL.text}
                              >
                                {t("time_for_discussion")}
                              </CustomText>
                              <View style={styles.dropdownWrap}>
                                <Pressable
                                  style={styles.dropdownTrigger}
                                  onPress={() => {
                                    AudioManager.playButtonClick();
                                    setOpenTimeDropdown((v) => !v);
                                  }}
                                >
                                  <CustomText variant="p" textColor={TTL.text}>
                                    {selectedDiscussionLabel}
                                  </CustomText>
                                  <FontAwesome
                                    name={
                                      openTimeDropdown
                                        ? "angle-up"
                                        : "angle-down"
                                    }
                                    size={20}
                                    color={TTL.text2}
                                  />
                                </Pressable>
                                {openTimeDropdown ? (
                                  <View style={styles.dropdownList}>
                                    <ScrollView
                                      nestedScrollEnabled
                                      showsVerticalScrollIndicator={false}
                                      keyboardShouldPersistTaps="handled"
                                    >
                                      {TIME_OPTIONS.map((sec) => (
                                        <Pressable
                                          key={sec}
                                          style={[
                                            styles.dropdownItem,
                                            sec === selectedSec &&
                                              styles.dropdownItemSelected,
                                          ]}
                                          onPress={() => {
                                            AudioManager.playButtonClick();
                                            setSelectedSec(sec);
                                            setOpenTimeDropdown(false);
                                          }}
                                        >
                                          <CustomText
                                            variant="p-small"
                                            textColor={
                                              sec === selectedSec
                                                ? TTL.text2
                                                : TTL.text
                                            }
                                          >
                                            {formatDiscussionLabel(sec)}
                                          </CustomText>
                                        </Pressable>
                                      ))}
                                    </ScrollView>
                                  </View>
                                ) : null}
                              </View>
                            </View>
                            <View style={styles.nameDivider} />
                            <View
                              style={[
                                styles.settingsSection,
                                styles.packsSection,
                              ]}
                            >
                              <CustomText
                                variant="h6"
                                className="text-center mb-2"
                                textColor={TTL.text}
                              >
                                {t("packages_included")}
                              </CustomText>
                              {packsLoading ? (
                                <View style={styles.packsLoading}>
                                  <ActivityIndicator
                                    size="small"
                                    color={TTL.text2}
                                  />
                                </View>
                              ) : (
                                <ScrollView
                                  style={styles.packsScroll}
                                  contentContainerStyle={
                                    styles.packsScrollContent
                                  }
                                  showsVerticalScrollIndicator={false}
                                  nestedScrollEnabled
                                >
                                  {availablePacks.length === 0 ? (
                                    <CustomText
                                      variant="p-small"
                                      className="text-center py-2"
                                      textColor={TTL.text2}
                                    >
                                      {t("no_packs_available") ||
                                        "No question packs available."}
                                    </CustomText>
                                  ) : (
                                    <View style={styles.packsList}>
                                      {availablePacks.map((pack) => {
                                        const checked = selectedSlugs.includes(
                                          pack.slug,
                                        );
                                        const isMain = isMainPack(pack.slug);
                                        return (
                                          <Pressable
                                            key={pack.slug}
                                            onPress={() => {
                                              AudioManager.playButtonClick();
                                              setSelectedSlugs((prev) => {
                                                if (prev.includes(pack.slug)) {
                                                  if (prev.length === 1) {
                                                    Alert.alert(
                                                      t("required_alert_title"),
                                                      t(
                                                        "required_alert_message",
                                                      ),
                                                    );
                                                    return prev;
                                                  }
                                                  return prev.filter(
                                                    (x) => x !== pack.slug,
                                                  );
                                                }
                                                if (prev.length >= 5) {
                                                  Alert.alert(
                                                    t("limit_alert_title"),
                                                    t("limit_alert_message"),
                                                  );
                                                  return prev;
                                                }
                                                return [...prev, pack.slug];
                                              });
                                            }}
                                            style={[
                                              styles.packRow,
                                              checked && styles.packRowChecked,
                                            ]}
                                          >
                                            <CustomText
                                              variant="p-small"
                                              textColor={
                                                checked ? TTL.text : TTL.text2
                                              }
                                            >
                                              {pack.title} (
                                              {pack.questionsCount})
                                              {isMain ? " ★" : ""}
                                            </CustomText>
                                            <View
                                              style={[
                                                styles.checkbox,
                                                checked &&
                                                  styles.checkboxChecked,
                                              ]}
                                            >
                                              {checked ? (
                                                <FontAwesome
                                                  name="check"
                                                  size={12}
                                                  color="#fff"
                                                />
                                              ) : null}
                                            </View>
                                          </Pressable>
                                        );
                                      })}
                                    </View>
                                  )}
                                </ScrollView>
                              )}
                            </View>
                          </View>
                        </LightPlate>
                      </View>
                    </View>
                    <View
                      style={[
                        { paddingHorizontal: scaleOnce(24), marginTop: scaleOnce(8) },
                        styles.ctaBelowSettings,
                      ]}
                    >
                      {createError ? (
                        <CustomText className="text-red-200 text-center">
                          {createError}
                        </CustomText>
                      ) : null}
                      <CustomButton
                        title={t("online_create_room_btn")}
                        fullWidth
                        onPress={() => {
                          AudioManager.playButtonClick();
                          void handleCreateRoom();
                        }}
                        disabled={creating}
                        backgroundImage={backgrounds.bg026}
                        shadowColor="#005f07"
                      />
                      {creating ? (
                        <ActivityIndicator color={TTL.text} size="large" />
                      ) : null}
                    </View>
                  </Animated.View>
                ) : (
                  <Animated.View
                    style={{
                      opacity: roomOpacity,
                      transform: [{ translateY: roomTranslateY }],
                    }}
                    className="gap-5 w-full items-stretch"
                  >
                    <View style={styles.modalWrap}>
                      <View style={styles.namePlateShadow}>
                        <LightPlate
                          source={backgrounds.bg005}
                          resizeMode="stretch"
                          imageStyle={{ borderRadius: scaleOnce(18) }}
                          style={styles.namePlate}
                        >
                          <View style={styles.namePlateContent}>
                            <TouchableOpacity
                              onPress={() => void copyCode()}
                              activeOpacity={0.9}
                            >
                              <View style={styles.codeBox}>
                                <CustomText
                                  variant="h4-headline"
                                  className="text-center tracking-[0.2em]"
                                  textColor={TTL.text}
                                >
                                  {joinCode}
                                </CustomText>
                              </View>
                            </TouchableOpacity>
                            <View style={styles.nameDivider} />

                            <View style={styles.quickActionsRow}>
                              <Pressable
                                onPress={() => void copyCode()}
                                style={styles.quickActionItem}
                              >
                                <View className="flex-row items-center gap-2 justify-center">
                                  <Feather
                                    name="copy"
                                    size={18}
                                    color={TTL.text}
                                  />
                                  <CustomText
                                    variant="p-small"
                                    textColor={TTL.text}
                                    numberOfLines={2}
                                  >
                                    {t("copy_link")}
                                  </CustomText>
                                </View>
                              </Pressable>
                              <Pressable
                                onPress={() => void shareCode()}
                                style={styles.quickActionItem}
                              >
                                <View className="flex-row items-center gap-2 justify-center">
                                  <Feather
                                    name="share-2"
                                    size={18}
                                    color={TTL.text}
                                  />
                                  <CustomText
                                    variant="p-small"
                                    textColor={TTL.text}
                                    numberOfLines={2}
                                  >
                                    {t("share")}
                                  </CustomText>
                                </View>
                              </Pressable>
                            </View>
                            <View style={styles.nameDivider} />
                            <View style={styles.roomMetaBox}>
                              <CustomText
                                variant="p-small"
                                className="text-center"
                                textColor={TTL.text}
                              >
                                {t("online_waiting_players_status", {
                                  defaultValue: "Waiting players: {{count}}",
                                  count: participantCount,
                                })}
                              </CustomText>
                              <CustomText
                                variant="p-xsmall"
                                className="text-center mt-1"
                                textColor={TTL.text2}
                              >
                                {t("online_room_places", {
                                  count: participantCount,
                                  capacity,
                                })}
                              </CustomText>
                              <CustomText
                                variant="p-xsmall"
                                className="text-center mt-1"
                                textColor={TTL.text2}
                              >
                                {connLabel}
                              </CustomText>
                              {hostSecret ? (
                                <CustomText
                                  variant="p-xsmall"
                                  className="text-center mt-2"
                                  textColor={TTL.text2}
                                >
                                  {t("online_host_secret_hint")}
                                </CustomText>
                              ) : null}
                            </View>
                          </View>
                        </LightPlate>
                      </View>
                    </View>

                    <View
                      style={[
                        { paddingHorizontal: horizontalPadding },
                        styles.ctaBelowSettings,
                      ]}
                    >
                      <Animated.View
                        style={{
                          transform: [{ scale: playersPulse }],
                        }}
                        className="w-full"
                      >
                        <View className="flex-row flex-wrap gap-2 justify-center">
                          {Array.from({
                            // Every place up to 10: taken, open, or locked.
                            length: Math.max(roomMax, participantCount),
                          }).map((_, i) => {
                            const active = i < participantCount;
                            const locked = !active && i >= capacity;
                            if (locked) {
                              return (
                                <Pressable
                                  key={i}
                                  accessibilityRole="button"
                                  accessibilityLabel={t("online_slot_locked_a11y")}
                                  onPress={() =>
                                    setLockedSlot(
                                      isPremium
                                        ? { kind: "ROOM_PERK" }
                                        : {
                                            kind: "PREMIUM",
                                            mode: "online",
                                            free: PLAYER_LIMITS.online.free,
                                          },
                                    )
                                  }
                                >
                                  <View
                                    style={[
                                      styles.playerSlotBg,
                                      styles.playerSlotBgInactive,
                                      styles.playerSlotLocked,
                                    ]}
                                  >
                                    <MaterialCommunityIcons
                                      name="lock"
                                      size={20}
                                      color={TTL.text2}
                                    />
                                  </View>
                                </Pressable>
                              );
                            }
                            return (
                              <Animated.View
                                key={i}
                                style={{
                                  transform: [
                                    {
                                      scale: i < SLOT_MAX ? slotScale[i] : 1,
                                    },
                                  ],
                                }}
                              >
                                <View
                                  style={[
                                    styles.playerSlotBg,
                                    active
                                      ? styles.playerSlotBgActive
                                      : styles.playerSlotBgInactive,
                                  ]}
                                >
                                  {active && i < SLOT_MAX ? (
                                    <Animated.View
                                      pointerEvents="none"
                                      style={[
                                        StyleSheet.absoluteFill,
                                        {
                                          borderRadius: scaleOnce(10),
                                          backgroundColor: "#FFFFFF",
                                          opacity: slotGlow[i],
                                        },
                                      ]}
                                    />
                                  ) : null}
                                  <MaterialCommunityIcons
                                    name={active ? "account-check" : "account"}
                                    size={24}
                                    color={active ? "#FFFFFF" : TTL.text2}
                                  />
                                </View>
                              </Animated.View>
                            );
                          })}
                        </View>
                      </Animated.View>
                    </View>

                    {/* Friends invite panel — same wrapper as room code plate for matching width */}
                    {friendsForInvite.length > 0 && (
                      <View style={styles.modalWrap}>
                        <View style={styles.namePlateShadow}>
                          <LightPlate
                            source={backgrounds.bg005}
                            resizeMode="stretch"
                            imageStyle={{ borderRadius: scaleOnce(18) }}
                            style={styles.namePlate}
                          >
                            <View style={styles.namePlateContent}>
                              <CustomText
                                variant="p"
                                className="text-center"
                                textColor={TTL.text2}
                              >
                                {t("online_invite_friends")}
                              </CustomText>
                              {friendsForInvite.map((f) => (
                                <Fragment key={f.friendshipId}>
                                  <View style={styles.nameDivider} />
                                  <View style={styles.inviteFriendRow}>
                                    <CustomText
                                      variant="p-small"
                                      textColor={TTL.text}
                                      style={{ flex: 1 }}
                                      numberOfLines={1}
                                    >
                                      {f.name}
                                    </CustomText>
                                    <Pressable
                                      onPress={() =>
                                        void handleInviteFriend(f.friendshipId)
                                      }
                                      disabled={invitedFriendIds.has(
                                        f.friendshipId,
                                      )}
                                      style={[
                                        styles.inviteFriendBtn,
                                        invitedFriendIds.has(f.friendshipId) &&
                                          styles.inviteFriendBtnDone,
                                      ]}
                                    >
                                      <CustomText
                                        variant="p-xsmall"
                                        textColor={
                                          invitedFriendIds.has(f.friendshipId)
                                            ? TTL.text2
                                            : "#fff"
                                        }
                                      >
                                        {invitedFriendIds.has(f.friendshipId)
                                          ? t("online_invited")
                                          : t("online_invite_btn")}
                                      </CustomText>
                                    </Pressable>
                                  </View>
                                </Fragment>
                              ))}
                            </View>
                          </LightPlate>
                        </View>
                      </View>
                    )}

                    {/* Start button — only rendered (and takes layout space) when game can start */}
                    {canStartGame && (
                      <Animated.View
                        style={{
                          paddingHorizontal: horizontalPadding,
                          opacity: startCtaOpacity,
                          transform: [{ scale: startCtaScale }],
                        }}
                      >
                        <CustomButton
                          title={t("online_start_game_btn")}
                          fullWidth
                          onPress={() => void handleStartGame()}
                          disabled={!canStartGame}
                          backgroundImage={backgrounds.bg026}
                          shadowColor="#005f07"
                        />
                      </Animated.View>
                    )}
                  </Animated.View>
                )}
              </View>
            </View>
          </ScrollView>
          {copyToastVisible ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.copyToastOuter,
                {
                  opacity: copyToastOpacity,
                  paddingHorizontal: horizontalPadding,
                },
              ]}
            >
              <LightPlate
                source={backgrounds.bg005}
                resizeMode="stretch"
                imageStyle={{ borderRadius: scaleOnce(14) }}
                style={styles.copyToastPlate}
              >
                <CustomText
                  variant="p-small"
                  className="text-center"
                  textColor={TTL.text}
                >
                  {t("online_code_copied_toast")}
                </CustomText>
              </LightPlate>
            </Animated.View>
          ) : null}
          {showStartTransition ? (
            <Round1TransitionOverlay onDone={onStartTransitionDone} />
          ) : null}
          {showLeaveRoomModal ? (
            <Pressable
              style={styles.plateModalBackdrop}
              onPress={() => setShowLeaveRoomModal(false)}
            >
              <TouchableWithoutFeedback accessible={false}>
                <View
                  style={[styles.plateModalCenter, { width: plateModalWidth }]}
                >
                  <LightPlate
                    source={backgrounds.bg005}
                    resizeMode="stretch"
                    imageStyle={{ borderRadius: scaleOnce(18) }}
                    style={[styles.plateModalCard, { width: plateModalWidth }]}
                  >
                    <CustomText
                      variant="p"
                      className="text-center"
                      textColor={TTL.text2}
                    >
                      {t("online_leave_room_title")}
                    </CustomText>
                    <View style={styles.nameDivider} />
                    <CustomText
                      variant="p-small"
                      className="text-center px-2"
                      textColor={TTL.text}
                    >
                      {t("online_leave_room_message")}
                    </CustomText>
                    <View style={styles.modalBtnRow}>
                      <Pressable
                        style={styles.modalSecondaryBtn}
                        onPress={() => setShowLeaveRoomModal(false)}
                      >
                        <CustomText variant="p-small" textColor={TTL.text}>
                          {t("cancel")}
                        </CustomText>
                      </Pressable>
                      <Pressable
                        style={styles.modalPrimaryBtn}
                        onPress={() => void confirmLeaveAndCloseRoom()}
                      >
                        <CustomText variant="p-small" textColor="#fff">
                          {t("online_leave_room_confirm")}
                        </CustomText>
                      </Pressable>
                    </View>
                  </LightPlate>
                </View>
              </TouchableWithoutFeedback>
            </Pressable>
          ) : null}
          {showRoomEndedModal ? (
            <Pressable
              style={styles.plateModalBackdrop}
              onPress={dismissRoomEndedAndExit}
            >
              <TouchableWithoutFeedback accessible={false}>
                <View
                  style={[styles.plateModalCenter, { width: plateModalWidth }]}
                >
                  <LightPlate
                    source={backgrounds.bg005}
                    resizeMode="stretch"
                    imageStyle={{ borderRadius: scaleOnce(18) }}
                    style={[styles.plateModalCard, { width: plateModalWidth }]}
                  >
                    <CustomText
                      variant="p"
                      className="text-center"
                      textColor={TTL.text2}
                    >
                      {t("online_room_ended_title")}
                    </CustomText>
                    <View style={styles.nameDivider} />
                    <CustomText
                      variant="p-small"
                      className="text-center px-2"
                      textColor={TTL.text}
                    >
                      {t("online_room_ended_message")}
                    </CustomText>
                    <Pressable
                      style={[
                        styles.modalPrimaryBtn,
                        { marginTop: scaleOnce(12), alignSelf: "stretch" },
                      ]}
                      onPress={dismissRoomEndedAndExit}
                    >
                      <CustomText variant="p-small" textColor="#fff">
                        {t("ok")}
                      </CustomText>
                    </Pressable>
                  </LightPlate>
                </View>
              </TouchableWithoutFeedback>
            </Pressable>
          ) : null}
        </SafeAreaView>
      </UiStyleProvider>

      {/* A locked place: Premium (free host) or a perk player opens it. */}
      <PlayerLimitSheet
        visible={lockedSlot !== null}
        count={capacity + 1}
        reason={lockedSlot}
        onClose={() => setLockedSlot(null)}
        allowStore={false}
      />
      {videoTip.visible && <VideoCallTip onClose={videoTip.close} />}
    </FullBleedStack>
  );
}

const styles = createScaledStyles({
  column: {
    width: "100%",
    flexGrow: 1,
  },
  // White panel under the logo: rounded top corners, square at the bottom edge.
  sheet: {
    flexGrow: 1,
    marginTop: SHEET_GAP,
    paddingBottom: 24,
    gap: 12,
    backgroundColor: TTL.bg,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
  },
  root: { flex: 1, backgroundColor: "#0a0a0a" },
  safe: { flex: 1, backgroundColor: "transparent" },
  plateModalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "stretch",
    paddingHorizontal: 20,
    zIndex: 10000,
  },
  plateModalCenter: {
    alignSelf: "center",
    alignItems: "stretch",
    maxWidth: "100%",
  },
  plateModalCard: {
    alignSelf: "stretch",
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 18,
    overflow: "hidden",
  },
  modalBtnRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
    justifyContent: "center",
  },
  modalSecondaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 8,
    backgroundColor: TTL.fill,
    borderWidth: 0,
    borderColor: TTL.line,
  },
  modalPrimaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 8,
    backgroundColor: TTL.primary,
    borderWidth: 0,
    borderColor: TTL.text2,
  },
  ctaBelowSettings: {
    zIndex: 1,
  },
  modalWrap: {
    width: "100%",
    alignSelf: "stretch",
    paddingHorizontal: 24,
    zIndex: 30,
    elevation: 12,
  },
  namePlateShadow: {
    shadowColor: "#fff",
    shadowOpacity: 0,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 14,
    width: "100%",
    alignSelf: "stretch",
  },
  namePlate: {
    borderRadius: 18,
    // paddingHorizontal: 24,
    paddingVertical: 20,
    alignItems: "center",
    shadowColor: "transparent",
    shadowOpacity: 0.8,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 4 },
    elevation: 14,
    borderTopWidth: 1,
    borderTopColor: TTL.line,
    borderBottomWidth: 1,
    borderBottomColor: TTL.line,
    overflow: "hidden",
    width: "100%",
    alignSelf: "stretch",
  },
  namePlateContent: {
    width: "100%",
    maxWidth: "100%",
    alignSelf: "stretch",
    paddingHorizontal: 20,
  },
  settingsSection: {
    width: "100%",
    alignSelf: "stretch",
    alignItems: "center",
  },
  packsSection: {
    zIndex: 0,
  },
  nameDivider: {
    alignSelf: "center",
    width: "88%",
    maxWidth: "100%",
    height: 1,
    marginVertical: 10,
    // No rules between sections: spacing separates them.
    backgroundColor: "transparent",
  },
  livesRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
    marginBottom: 4,
    justifyContent: "center",
  },
  livesOption: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    backgroundColor: TTL.fill,
    borderWidth: 0,
    borderColor: TTL.line,
  },
  livesOptionSelected: {
    // Chosen option: black with white text.
    backgroundColor: TTL.text,
  },
  dropdownWrap: {
    width: "100%",
    alignSelf: "stretch",
    marginTop: 6,
    marginBottom: 4,
    position: "relative",
    zIndex: 100,
    elevation: 24,
  },
  dropdownTrigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: TTL.fill,
    borderWidth: 0,
    borderColor: TTL.line,
  },
  // Opens in the flow under the trigger: an absolutely placed list hangs
  // outside its parent, where it cannot be touched or scrolled.
  dropdownList: {
    marginTop: 6,
    borderRadius: 8,
    backgroundColor: TTL.card,
    borderWidth: 1,
    borderColor: TTL.line,
    overflow: "hidden",
    maxHeight: 220,
    zIndex: 30,
    elevation: 12,
  },
  dropdownItem: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  dropdownItemSelected: {
    backgroundColor: TTL.fill,
  },
  packsLoading: {
    paddingVertical: 20,
    alignItems: "center",
  },
  packsScroll: {
    width: "100%",
    alignSelf: "stretch",
    maxHeight: 200,
  },
  packsScrollContent: {
    paddingVertical: 4,
    gap: 8,
  },
  packsList: {
    width: "100%",
    alignSelf: "stretch",
    gap: 8,
  },
  packRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: TTL.fill,
    borderWidth: 0,
    borderColor: TTL.line,
  },
  packRowChecked: {
    backgroundColor: TTL.fill,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: TTL.text2,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: {
    backgroundColor: TTL.primary,
    borderColor: TTL.primary,
  },
  codeBox: {
    width: "100%",
    maxWidth: "100%",
    alignSelf: "stretch",
    backgroundColor: TTL.fill,
    borderRadius: 8,
    borderWidth: 0,
    borderColor: TTL.line,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  quickActionsRow: {
    width: "100%",
    alignSelf: "stretch",
    flexDirection: "row",
    gap: 8,
  },
  quickActionItem: {
    flex: 1,
    minWidth: 0,
    borderRadius: 8,
    borderWidth: 0,
    borderColor: TTL.line,
    backgroundColor: TTL.fill,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  roomMetaBox: {
    width: "100%",
    alignSelf: "stretch",
    borderRadius: 8,
    borderWidth: 0,
    borderColor: TTL.line,
    backgroundColor: TTL.fill,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  playerSlotBg: {
    width: 48,
    height: 48,
    borderRadius: 8,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 0,
  },
  playerSlotBgActive: {
    backgroundColor: TTL.primary,
  },
  playerSlotBgInactive: {
    backgroundColor: TTL.fill,
  },
  playerSlotLocked: {
    opacity: 0.55,
  },
  copyToastOuter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 28,
    alignItems: "center",
    zIndex: 50,
  },
  copyToastPlate: {
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 0,
    borderColor: TTL.line,
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  inviteFriendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    // Light rule so each row is easy to follow across.
    borderBottomWidth: 1,
    borderBottomColor: TTL.fill,
  },
  inviteFriendBtn: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: TTL.primary,
    borderWidth: 0,
    borderColor: TTL.text2,
  },
  inviteFriendBtnDone: {
    backgroundColor: TTL.fill,
    borderColor: TTL.line,
  },
});
