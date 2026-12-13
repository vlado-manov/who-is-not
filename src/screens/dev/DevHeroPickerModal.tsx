import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  View,
  FlatList,
  Pressable,
  StyleSheet,
  Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppImage from "../../components/AppImage";
import CustomText from "../../components/common/CustomText";
import { useHeroesStore } from "../../store/useHeroesStore";
import type { ICharacter } from "../../types/character";
import { MODAL_ORIENTATIONS } from "../../constants/modalOrientations";

type Props = {
  visible: boolean;
  onClose: () => void;
  /** A hero id, or a skin id (the scene then shows that hero in the skin). */
  onSelect?: (heroId: string) => void;
  /**
   * Pick several (in tap order) and confirm: one player per pick. A hero and
   * its skin cannot both be picked — one hero per player, as in a game.
   */
  onSelectMany?: (heroIds: string[]) => void;
  minMany?: number;
  maxMany?: number;
};

type Entry = { item: ICharacter; heroName?: string; heroId: string };

const NUM_COLUMNS = 4;
const SCREEN_W = Dimensions.get("window").width;
const H_PAD = 16;
const GAP = 6;
const CELL_SIZE = Math.floor(
  (SCREEN_W - H_PAD * 2 - GAP * (NUM_COLUMNS - 1)) / NUM_COLUMNS
);

export default function DevHeroPickerModal({
  visible,
  onClose,
  onSelect,
  onSelectMany,
  minMany = 3,
  maxMany = 10,
}: Props) {
  const heroes = useHeroesStore((s) => s.heroes);
  const multi = !!onSelectMany;
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (visible) setPicked([]);
  }, [visible]);
  // Every hero, each followed by its skins.
  const entries = useMemo(
    () =>
      heroes.reduce<Entry[]>(
        (all, hero) =>
          all.concat(
            { item: hero, heroId: hero.id },
            (hero.skins ?? []).map((skin) => ({
              item: skin,
              heroName: hero.name,
              heroId: hero.id,
            })),
          ),
        [],
      ),
    [heroes],
  );

  const heroOf = useMemo(
    () => new Map(entries.map((e) => [e.item.id, e.heroId])),
    [entries],
  );

  const handleSelect = (entry: Entry) => {
    if (!multi) {
      onSelect?.(entry.item.id);
      onClose();
      return;
    }
    setPicked((prev) => {
      if (prev.includes(entry.item.id)) return prev.filter((id) => id !== entry.item.id);
      // Another look of the same hero is swapped for this one.
      const rest = prev.filter((id) => heroOf.get(id) !== entry.heroId);
      return rest.length >= maxMany ? rest : [...rest, entry.item.id];
    });
  };

  const renderItem = ({ item: entry }: { item: Entry }) => {
    const { item, heroName } = entry;
    const order = picked.indexOf(item.id);
    return (
    <Pressable
      onPress={() => handleSelect(entry)}
      style={({ pressed }) => [
        styles.cell,
        heroName && styles.skinCell,
        (pressed || order >= 0) && styles.cellPressed,
      ]}
    >
      <AppImage
        source={item.profileImage}
        style={styles.portrait}
        contentFit="cover"
      />
      {heroName ? (
        <View style={styles.skinTag}>
          <CustomText variant="p-small" style={styles.skinTagText}>
            SKIN
          </CustomText>
        </View>
      ) : null}
      {order >= 0 ? (
        <View style={styles.orderBadge}>
          <CustomText variant="p-small" style={styles.orderText}>
            {order + 1}
          </CustomText>
        </View>
      ) : null}
      <CustomText variant="p-small" style={styles.name} numberOfLines={1}>
        {heroName ? `${heroName} · ${item.name}` : item.name}
      </CustomText>
    </Pressable>
    );
  };

  return (
    <Modal
supportedOrientations={MODAL_ORIENTATIONS}
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <SafeAreaView style={styles.container} edges={["top", "bottom", "left", "right"]}>
          <CustomText variant="h5" style={styles.title}>
            {multi
              ? minMany === maxMany
                ? `Select ${minMany} heroes`
                : `Select ${minMany}–${maxMany} heroes`
              : "Select Hero"}
          </CustomText>
          <FlatList
            data={entries}
            keyExtractor={(e) => e.item.id}
            numColumns={NUM_COLUMNS}
            renderItem={renderItem}
            contentContainerStyle={styles.grid}
            columnWrapperStyle={styles.row}
            showsVerticalScrollIndicator={false}
          />
          {multi ? (
            <Pressable
              disabled={picked.length < minMany}
              onPress={() => {
                onSelectMany?.(picked);
                onClose();
              }}
              style={[styles.confirmBtn, picked.length < minMany && { opacity: 0.4 }]}
            >
              <CustomText variant="p" style={styles.confirmText}>
                {`Use ${picked.length} heroes`}
              </CustomText>
            </Pressable>
          ) : null}
          <Pressable onPress={onClose} style={styles.cancelBtn}>
            <CustomText variant="p" style={styles.cancelText}>
              Cancel
            </CustomText>
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
  },
  container: {
    flex: 1,
    paddingHorizontal: H_PAD,
  },
  title: {
    color: "#f5d76e",
    textAlign: "center",
    marginTop: 16,
    marginBottom: 12,
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  grid: {
    paddingBottom: 12,
  },
  row: {
    gap: GAP,
    marginBottom: GAP,
  },
  cell: {
    width: CELL_SIZE,
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#333",
    backgroundColor: "#111",
  },
  skinCell: {
    borderColor: "#7C3AED",
  },
  skinTag: {
    position: "absolute",
    top: 4,
    right: 4,
    paddingHorizontal: 4,
    borderRadius: 4,
    backgroundColor: "#7C3AED",
  },
  skinTagText: {
    color: "#FFFFFF",
    fontSize: 8,
  },
  cellPressed: {
    borderColor: "#f5d76e",
    backgroundColor: "#1a1600",
  },
  portrait: {
    width: CELL_SIZE,
    height: CELL_SIZE,
  },
  name: {
    color: "#ccc",
    fontSize: 9,
    textAlign: "center",
    paddingHorizontal: 2,
    paddingVertical: 3,
  },
  orderBadge: {
    position: "absolute",
    top: 4,
    left: 4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f5d76e",
  },
  orderText: {
    color: "#111",
    fontSize: 11,
  },
  confirmBtn: {
    alignItems: "center",
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: "#f5d76e",
    marginTop: 4,
  },
  confirmText: {
    color: "#111",
  },
  cancelBtn: {
    alignItems: "center",
    paddingVertical: 14,
    marginBottom: 8,
    borderTopWidth: 1,
    borderTopColor: "#333",
  },
  cancelText: {
    color: "#888",
  },
});
