import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import CustomButton from "../common/CustomButton";
import { backgrounds } from "../../../assets/backgrounds";
import { useScale } from "../../utils/scale";
import {
  flushFunFactVote,
  getStoredFunFactVote,
  setFunFactVote,
} from "../../utils/funFactVotes";

type Thumb = "up" | "down";

// Same look as the fun-fact plate: cream bg005 face, brown ink, gold edge.
const INK = "#592410";
const INK_SOFT = "rgba(118,42,5,0.55)";
const GOLD = "#ffd800";
const RETRY_DELAY_MS = 6000;

type Props = { funFactId: string };

/** Thumbs up / down for the fun fact on the WinnerScreen. Never blocks the screen. */
export default function FunFactRating({ funFactId }: Props) {
  const { t } = useTranslation();
  const { sz } = useScale();
  const [selected, setSelected] = useState<Thumb | null>(null);
  const pop = useRef({
    up: new Animated.Value(1),
    down: new Animated.Value(1),
  }).current;
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSelected(null);
    void getStoredFunFactVote(funFactId).then((stored) => {
      if (cancelled) return;
      setSelected(stored?.vote ?? null);
      if (stored && !stored.synced) void flushFunFactVote(funFactId);
    });
    return () => {
      cancelled = true;
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
  }, [funFactId]);

  const playPop = useCallback(
    (thumb: Thumb) => {
      pop[thumb].setValue(0.7);
      Animated.spring(pop[thumb], {
        toValue: 1,
        friction: 3,
        tension: 160,
        useNativeDriver: true,
      }).start();
    },
    [pop],
  );

  const onPress = useCallback(
    (thumb: Thumb) => {
      const next = selected === thumb ? null : thumb;
      setSelected(next);
      if (next) playPop(thumb);
      void setFunFactVote(funFactId, next ?? "none").then(() => {
        if (retryTimer.current) clearTimeout(retryTimer.current);
        retryTimer.current = setTimeout(() => {
          void flushFunFactVote(funFactId);
        }, RETRY_DELAY_MS);
      });
    },
    [funFactId, playPop, selected],
  );

  const renderThumb = (thumb: Thumb) => {
    const active = selected === thumb;
    const base = thumb === "up" ? "thumbs-up" : "thumbs-down";
    return (
      <Animated.View style={{ transform: [{ scale: pop[thumb] }] }}>
        <View style={{ width: sz(84) }}>
        <CustomButton
          title=""
          btnSize="xs"
          fullWidth
          backgroundImage={backgrounds.bg005}
          glow
          glowColor={active ? "rgba(255,204,0,1)" : "rgba(255,216,0,0.35)"}
          glowIntensity={active ? 14 : 6}
          shadowColor="#a06e3c"
          borderColor={active ? GOLD : "rgba(251,192,32,0.9)"}
          borderWidth={active ? 2 : 1}
          accessibilityLabel={t(
            thumb === "up" ? "winner_fun_fact_like" : "winner_fun_fact_dislike",
          )}
          iconNode={
            <Ionicons
              name={active ? base : (`${base}-outline` as const)}
              size={sz(22)}
              color={active ? INK : INK_SOFT}
            />
          }
          onPress={() => onPress(thumb)}
        />
        </View>
      </Animated.View>
    );
  };

  return (
    <View
      style={{ flexDirection: "row", gap: sz(14), marginTop: sz(10) }}
      accessibilityRole="toolbar"
    >
      {renderThumb("up")}
      {renderThumb("down")}
    </View>
  );
}
