import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { TT } from "../../constants/tiktokTheme";

/** Narrower cards (three columns): smaller name and hearts. */
const CAM_COMPACT_CARD_WIDTH = 130;
import { Image } from "expo-image";

import CamHearts from "./CamHearts";
import {
  CAM_FONT,
  CAM_LAYOUT,
  CAM_OUT_DIM,
  CAM_TIMING,
} from "../../screens/Cam/cam.constants";
import type { CamPlayer } from "../../screens/Cam/cam.types";
import type {
  CamGridCell,
  CamGridLayout,
} from "../../screens/Cam/camGridLayout";

/** A light, pastel tone of a player's colour (mixed with white). */
export function camLightTone(hex: string, amount = 0.45): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

type Props = {
  players: CamPlayer[];
  layout: CamGridLayout;
  /** When set, hearts are shown and players at 0 are dimmed as eliminated. */
  lives?: { current: Record<string, number>; max: number };
  /** Players whose photos shake once (their lives were just revealed). */
  shakeIds?: string[];
  /** Slot left empty because a photo is still flying into it. */
  hiddenIndex?: number;
  /** Kept for callers; the cards already start below the notch. */
  topInset?: number;
  /** Tapping a photo (to enlarge it). */
  onPressCell?: (index: number) => void;
};

/**
 * The players together: rounded photo cards with space around them, each with
 * a thin glowing frame in the player's colour, the name at the bottom over a
 * soft shade and the hearts in the top corner.
 */
export default function CamRosterGrid({
  players,
  layout,
  lives,
  shakeIds = [],
  hiddenIndex,
  onPressCell,
}: Props) {
  return (
    <View style={{ width: layout.width, height: layout.height }}>
      {players.map((player, index) => {
        const cell = layout.cells[index];
        if (!cell || !player.photoUri) return null;
        return (
          <RosterCell
            key={player.id}
            player={player}
            photoUri={player.photoUri}
            photoHidden={index === hiddenIndex}
            cell={cell}
            lives={lives?.current[player.id]}
            maxLives={lives?.max ?? 0}
            shake={shakeIds.includes(player.id)}
            compact={cell.width < CAM_COMPACT_CARD_WIDTH}
            onPress={onPressCell ? () => onPressCell(index) : undefined}
          />
        );
      })}
    </View>
  );
}

type CellProps = {
  player: CamPlayer;
  photoUri: string;
  /** Its selfie is still flying in: the card waits with an empty photo. */
  photoHidden: boolean;
  cell: CamGridCell;
  lives: number | undefined;
  maxLives: number;
  shake: boolean;
  /** Short cell (7+ players): smaller name and hearts. */
  compact: boolean;
  onPress?: () => void;
};

function RosterCell({
  player,
  photoUri,
  photoHidden,
  cell,
  lives,
  maxLives,
  shake,
  compact,
  onPress,
}: CellProps) {
  const shakeX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!shake) return;
    const step = (toValue: number) =>
      Animated.timing(shakeX, {
        toValue,
        duration: CAM_TIMING.cellShakeStepMs,
        useNativeDriver: true,
      });
    const anim = Animated.sequence([
      step(8),
      step(-8),
      step(6),
      step(-6),
      step(0),
    ]);
    anim.start();
    return () => anim.stop();
  }, [shake, shakeX]);

  const photo = camCardPhotoRect(cell);
  return (
    <Animated.View
      style={[
        styles.cell,
        {
          left: cell.x,
          top: cell.y,
          width: cell.width,
          height: cell.height,
          transform: [{ translateX: shakeX }],
        },
      ]}
    >
      <Pressable
        disabled={!onPress}
        accessibilityRole="imagebutton"
        accessibilityLabel={player.name}
        onPress={onPress}
        style={[
          styles.photo,
          {
            width: photo.width,
            height: photo.height,
            borderColor: camLightTone(player.color),
          },
        ]}
      >
        {!photoHidden && (
          <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        )}
        {lives !== undefined && lives <= 0 && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.out]} />
        )}
        {lives !== undefined && (
          <View pointerEvents="none" style={[styles.hearts, compact && styles.heartsCompact]}>
            <CamHearts
              count={lives}
              max={maxLives}
              size={compact || maxLives > 3 ? CAM_LAYOUT.heartSizeSmall : CAM_LAYOUT.heartSize}
              losing={false}
            />
          </View>
        )}
      </Pressable>
      {/* Name row under the photo, as in the profile's lists. */}
      <View style={styles.nameRow}>
        <View style={[styles.labelDot, compact && styles.labelDotCompact, { backgroundColor: player.color }]} />
        <Text style={[styles.nameText, compact && styles.nameTextCompact]} numberOfLines={1}>
          {player.name}
        </Text>
      </View>
    </Animated.View>
  );
}

/** Where the photo sits inside a card (the flying selfie lands exactly here). */
export function camCardPhotoRect(cell: CamGridCell): CamGridCell {
  const pad = CAM_LAYOUT.cardPadding;
  const size = cell.width - pad * 2;
  return { x: cell.x + pad, y: cell.y + pad, width: size, height: size };
}

type RibbonProps = {
  name: string;
  color: string;
  topInset?: number;
  /** Short cell: a smaller pill. */
  compact?: boolean;
};

/**
 * The player's name as a TikTok LIVE guest label: a dark translucent pill in
 * the top-left corner with a dot in the player's colour.
 */
export function CamNameRibbon({ name, color, topInset = 0, compact = false }: RibbonProps) {
  return (
    <View
      pointerEvents="none"
      style={[
        styles.pill,
        { top: topInset + (compact ? PILL_TOP_COMPACT : PILL_TOP) },
        compact && styles.pillCompact,
      ]}
    >
      <View style={[styles.pillDot, { backgroundColor: color }]} />
      <Text style={[styles.pillText, compact && styles.pillTextCompact]} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}


const PILL_TOP = 10;
const PILL_HEIGHT = 30;
const PILL_TOP_COMPACT = 6;
const PILL_HEIGHT_COMPACT = 24;

const styles = StyleSheet.create({
  // A profile-style card: dark glass, small radius, a thin line.
  cell: {
    position: "absolute",
    borderRadius: TT.cardRadius,
    borderWidth: 1,
    borderColor: TT.line,
    backgroundColor: TT.surface,
    padding: CAM_LAYOUT.cardPadding,
  },
  photo: {
    borderRadius: TT.radius,
    borderWidth: CAM_LAYOUT.cardBorderWidth,
    overflow: "hidden",
    backgroundColor: TT.surface2,
  },
  nameRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 4,
  },
  nameText: {
    flexShrink: 1,
    color: TT.text,
    fontFamily: CAM_FONT.bold,
    fontSize: 16,
  },
  nameTextCompact: { fontSize: 13 },
  labelDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  labelDotCompact: { width: 8, height: 8, borderRadius: 4 },
  out: {
    backgroundColor: CAM_OUT_DIM,
  },
  pill: {
    position: "absolute",
    left: 8,
    maxWidth: "78%",
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    paddingLeft: 8,
    paddingRight: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  pillDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  pillText: {
    flexShrink: 1,
    color: "#FFFFFF",
    fontFamily: CAM_FONT.bold,
    fontSize: 15,
  },
  pillCompact: {
    height: PILL_HEIGHT_COMPACT,
    borderRadius: PILL_HEIGHT_COMPACT / 2,
    paddingLeft: 6,
    paddingRight: 10,
    gap: 5,
  },
  pillTextCompact: { fontSize: 13 },
  hearts: {
    position: "absolute",
    top: 6,
    left: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  heartsCompact: { top: 4, left: 4, paddingHorizontal: 5 },
});
