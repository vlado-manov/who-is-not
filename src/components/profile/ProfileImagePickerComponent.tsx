import { createScaledStyles } from "../../utils/scale";
import React, { useMemo } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";

import CamButton from "../cam/CamButton";
import CamSheet from "../cam/CamSheet";
import SingleProfileImagePickerComponent from "./SingleProfileImagePickerComponent";
import { useHeroesStore } from "../../store/useHeroesStore";
import { useAuthStore } from "../../store/useUserStore";
import { useDemoUnlocks } from "../../store/useDemoUnlocks";
import { isUnlockedFor } from "../../game/unlocks";
import type { ICharacter } from "../../types/character";

const SEPARATOR = 12;

type Props = {
  setImagePickerVisible: React.Dispatch<React.SetStateAction<boolean>>;
};

/**
 * Profile picture picker as a TikTok-style bottom sheet: swipe through the
 * heroes, each followed by its outfits; tap one to use it (locked ones stay
 * greyed out with a lock — an outfit also needs its hero).
 */
export default function ProfileImagePickerComponent({
  setImagePickerVisible,
}: Props) {
  const { t } = useTranslation();
  const heroes = useHeroesStore((s) => s.heroes);
  const userAvatarId = useAuthStore((s) => s.user.avatarId);
  const userUnlockedIds = useAuthStore((s) => s.user.unlockedCharacterIds);
  const demoIds = useDemoUnlocks((s) => s.ids);
  const close = () => setImagePickerVisible(false);

  const entries = useMemo(() => {
    const owned = new Set([...(userUnlockedIds ?? []), ...demoIds]);
    return heroes.reduce<{ item: ICharacter; unlocked: boolean }[]>(
      (all, hero) =>
        all.concat(
          { item: hero, unlocked: isUnlockedFor(hero, owned) },
          (hero.skins ?? []).map((skin) => ({
            item: skin,
            unlocked: isUnlockedFor(skin, owned, hero),
          })),
        ),
      [],
    );
  }, [heroes, userUnlockedIds, demoIds]);

  if (heroes.length === 0) return null;

  return (
    <CamSheet
      visible
      onClose={close}
      title={t("pick_profile_image")}
      closeLabel={t("close")}
    >
      <FlatList
        data={entries}
        horizontal
        keyExtractor={(entry) => entry.item.id}
        showsHorizontalScrollIndicator={false}
        // Bleeds to the sheet edges so the row can scroll under them.
        style={styles.list}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={{ width: SEPARATOR }} />}
        renderItem={({ item: { item, unlocked } }) => (
          <SingleProfileImagePickerComponent
            item={item}
            unlocked={unlocked}
            selected={item.slug === userAvatarId}
          />
        )}
      />
      <CamButton title={t("close")} onPress={close} />
    </CamSheet>
  );
}

const styles = createScaledStyles({
  list: {
    marginHorizontal: -20,
  },
  listContent: {
    paddingHorizontal: 20,
  },
});
