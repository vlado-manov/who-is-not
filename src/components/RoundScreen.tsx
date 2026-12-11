// src/components/RoundScreen.tsx
import React, { useCallback, useEffect, useRef } from "react";
import { View, ImageBackground, StyleSheet, useWindowDimensions } from "react-native";
import FullBleedStack from "./FullBleedStack";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";

import CustomText from "./common/CustomText";
import CustomButton from "./common/CustomButton";
import { backgrounds } from "../../assets/backgrounds";
import WarmBubblesOverlay from "./WarmBubblesOverlay";
import { GameStackParamList } from "../navigation/types";
import { useGameStore } from "../store/useGameStore";
import { makeRoundId, trackRoundStartedFromStore } from "../analytics/trackRound";
import { usePreventBack } from "../hooks/usePreventBack";
import { getOnlinePlayerIndex } from "../utils/onlinePlayerIndex";
import { createScaledStyles, useScale } from "../utils/scale";

type Nav = StackNavigationProp<GameStackParamList, "Round">;

const RoundScreen = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<Nav>();
  usePreventBack();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { sz } = useScale();
  const isTablet = Math.min(windowWidth, windowHeight) >= 768;
  const isLandscapeTablet = windowWidth >= 768 && windowWidth > windowHeight;

  const round = useGameStore((s) => s.round);
  const mode = useGameStore((s) => s.mode);
  const setCurrentRoundId = useGameStore((s) => s.setCurrentRoundId);
  const players = useGameStore((s) => s.players);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const firstPlayerName = players?.[0]?.name;

  const startRound = useGameStore((s) => s.startRound);

  // RoundScreen е само за Round 2+; Round 1 е в HeroPicker. A bonus round is
  // only revealed on the results screen.
  const displayRound = (round || 0) + 1;

  const runRoundStart = useCallback(() => {
    if (!players.length) return;

    const roundIndex = (round || 0) + 1;
    // Per run (a rematch keeps gameId): see getAnalyticsGameId.
    setCurrentRoundId(makeRoundId(roundIndex));

    startRound();
    // Queued (sync) — host / local only; reads the question picked above.
    trackRoundStartedFromStore(roundIndex);
  }, [players.length, round, setCurrentRoundId, startRound]);

  const onContinue = () => {
    runRoundStart();
    navigation.replace("PassDeviceGameplay", {
      playerIndex: 0,
    } as never);
  };

  const onlineRoundNavigatedRef = useRef(false);

  const onContinueOnline = useCallback(() => {
    if (onlineRoundNavigatedRef.current) return;
    onlineRoundNavigatedRef.current = true;
    runRoundStart();
    const idx = getOnlinePlayerIndex(players, onlinePlayerId);
    navigation.replace("Question", { playerIndex: idx } as never);
  }, [runRoundStart, players, onlinePlayerId, navigation]);

  useEffect(() => {
    if (mode !== "ONLINE") return;
    const id = setTimeout(() => {
      void onContinueOnline();
    }, 600);
    return () => clearTimeout(id);
  }, [mode, onContinueOnline]);

  return (
    <FullBleedStack
      rootStyle={{ flex: 1, backgroundColor: "#0a0a0a" }}
      backdrop={
        <ImageBackground
          source={isLandscapeTablet ? backgrounds.bg019t : backgrounds.bg019}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        >
          <WarmBubblesOverlay variant="normal" />
        </ImageBackground>
      }
    >
      <SafeAreaView
        style={{ flex: 1, backgroundColor: "transparent" }}
        edges={["right", "left"]}
      >
      <View className="flex-1 justify-center relative">
        <View style={isTablet ? styles.tabletCenter : undefined}>
          <CustomText variant="h2" sizeDelta={4} className="text-center mb-2" shadow>
            {t("round_label")}
          </CustomText>
          <CustomText className="text-center" variant="h0" sizeDelta={4} shadow>
            {displayRound}
          </CustomText>
        </View>
        {mode !== "ONLINE" ? (
          <View className="mb-16 absolute bottom-0 left-0 right-0">
            <View style={isTablet ? styles.tabletBottomBar : { paddingHorizontal: sz(64) }}>
              <CustomButton
                title={t("start_btn")}
                backgroundImage={backgrounds.bg026}
                glow
                glowColor="rgba(41,255,25,0.8)"
                shadowColor="#005f07"
                horizontalPadding={48}
                fullWidth
                onPress={onContinue}
              />
              <CustomText
                variant="footnote"
                className="text-center mt-2"
                style={{ fontFamily: "Onest-SemiBold" }}
              >
                <CustomText className="underline" style={{ fontFamily: "Onest-SemiBold" }}>{firstPlayerName}</CustomText>
                {", "}{t("round_start_hint")}
              </CustomText>
            </View>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
    </FullBleedStack>
  );
};

export default RoundScreen;

const styles = createScaledStyles({
  tabletCenter: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 560,
  },
  tabletBottomBar: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 560,
    paddingHorizontal: 32,
  },
});
