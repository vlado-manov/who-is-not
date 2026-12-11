import { View, TouchableOpacity, Animated, Pressable } from "react-native";
import React, { useRef, useState } from "react";
import * as Clipboard from "expo-clipboard";
import ProfileImageComponent from "./ProfileImageComponent";
import ProfileChangeNameModal from "./ProfileChangeNameModal";
import { useAuthStore } from "../../store/useUserStore";
import CustomText from "../common/CustomText";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useScale } from "../../utils/scale";
import AudioManager from "../../utils/audioManager";

type Props = {
  setImagePickerVisible: React.Dispatch<React.SetStateAction<boolean>>;
};

const ProfileInfoComponent = ({ setImagePickerVisible }: Props) => {
  const { t } = useTranslation();
  const { sz } = useScale();
  const authStatus = useAuthStore((s) => s.authStatus);
  const userName = useAuthStore((s) => s.user.name);
  const userId = useAuthStore((s) => s.user.id);
  const accountEmail = useAuthStore((s) => s.user.email);

  const [copied, setCopied] = useState(false);
  const [nameModalVisible, setNameModalVisible] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const handleCopy = async () => {
    if (!userId) return;
    await Clipboard.setStringAsync(String(userId));
    setCopied(true);

    Animated.sequence([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.delay(1200),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(() => setCopied(false));
  };

  return (
    <View className="items-center">
      <ProfileImageComponent setImagePickerVisible={setImagePickerVisible} />
      <View className="flex-row gap-2 items-center justify-center">
        <CustomText
          variant="h4-headline"
          className="text-center font-opensans-bold"
        >
          {userName}
        </CustomText>
        {authStatus !== "guest" && (
          <Pressable
            hitSlop={10}
            onPress={() => {
              AudioManager.playButtonClick();
              setNameModalVisible(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={t("profile_change_name_title")}
          >
            <Ionicons name="create-outline" size={sz(24)} color="rgba(255,255,255,0.9)" />
          </Pressable>
        )}
      </View>

      <ProfileChangeNameModal
        visible={nameModalVisible}
        onClose={() => setNameModalVisible(false)}
      />

      {authStatus === "guest" ? (
        <CustomText variant="p">{t("guest_playing")}</CustomText>
      ) : (
        <View className="items-center mt-2">
          {accountEmail ? <CustomText variant="p">{accountEmail}</CustomText> : null}
          <View className="flex-row items-center gap-2">
          <CustomText>ID: {userId}</CustomText>
          <TouchableOpacity onPress={handleCopy}>
            <Ionicons name="copy" size={sz(18)} color="white" />
          </TouchableOpacity>
          </View>
        </View>
      )}

      <Animated.View
        style={{
          opacity: fadeAnim,
          transform: [
            {
              translateY: fadeAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [4, 0],
              }),
            },
          ],
        }}
      >
        {copied && (
          <CustomText className="text-xs text-white/80 mt-1">
            {t("copied_to_clipboard")}
          </CustomText>
        )}
      </Animated.View>
    </View>
  );
};

export default ProfileInfoComponent;
