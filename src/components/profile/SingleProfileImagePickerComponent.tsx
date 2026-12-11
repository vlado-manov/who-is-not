import { createScaledStyles } from "../../utils/scale";
import { View, TouchableOpacity, StyleSheet } from "react-native";
import AppImage from "../AppImage";
import React from "react";
import { ICharacter } from "../../types/character";
import { AvatarId } from "../../../assets/characters";
import { useAuthStore } from "../../store/useUserStore";
import { FontAwesome } from "@expo/vector-icons";
import AudioManager from "../../utils/audioManager";
import PlayerDeathGrayscaleImage from "../game/PlayerDeathGrayscaleImage";
import { TT } from "../../constants/tiktokTheme";

const AVATAR_SIZE = 148;

type Props = {
  item: ICharacter;
  selected?: boolean;
  /** Unlocked for this player (also this session's purchases); defaults to the server's. */
  unlocked?: boolean;
};
const SingleProfileImagePickerComponent = ({ item, selected, unlocked = item.unlocked }: Props) => {
  const updateAvatar = useAuthStore((s) => s.updateAvatar);
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => {
        AudioManager.playButtonClick();
        unlocked ? updateAvatar(item.slug as AvatarId) : null;
      }}
      style={[styles.wrapper, selected && styles.wrapperSelected]}
    >
      {unlocked ? (
        <AppImage
          key={`profile-picker-${item.id}`}
          source={item.profileImage}
          contentFit="contain"
          style={styles.avatar}
        />
      ) : (
        <PlayerDeathGrayscaleImage
          source={item.profileImage}
          size={AVATAR_SIZE}
        />
      )}
      {!unlocked && (
        <View style={styles.lockWrap}>
          <FontAwesome name="lock" size={64} color="white" />
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = createScaledStyles({
  wrapper: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: TT.cardRadius,
    borderWidth: 3,
    borderColor: "transparent",
  },
  wrapperSelected: {
    borderColor: TT.primary,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
  },
  lockWrap: {
    position: "absolute",
    alignSelf: "center",
    top: "50%",
    marginTop: -32,
  },
});

export default SingleProfileImagePickerComponent;
