import React from "react";
import { Animated, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import CustomText from "../../components/common/CustomText";
import CustomButton from "../../components/common/CustomButton";
import CustomInput from "../../components/common/CustomInput";
import { backgrounds } from "../../../assets/backgrounds";
import { ICharacter } from "../../types/character";
import { useTranslation } from "react-i18next";
import { unlockOf } from "../../game/unlocks";
import { useLocalizedPrice } from "../../hooks/useLocalizedPrice";
import {
  TABLET_BUTTON_MAX_WIDTH,
  useScale,
  useScaledStyles,
} from "../../utils/scale";

type Props = {
  hero: ICharacter;

  isNaming: boolean;
  playerName: string;
  disabled: boolean;

  onChangeName: (v: string) => void;
  onConfirm: () => void;
  onInputFocus: () => void;
  onInputBlur: () => void;
  /** The name field was tapped (brings the game keyboard back). */
  onInputPress?: () => void;
  styles: any;
  style: any;
  /** Клавиатура: вдига целия футър (плочка + CTA) над клавиатурата. */
  keyboardLiftStyle?: object;
  inputRef?: React.Ref<any>;
  /** Landscape iPad: hug one side of the pane ("end" = flush against a stage on the right). */
  alignSide?: "start" | "end";
};

export function HeroPickerFooter({
  hero,
  isNaming,
  playerName,
  disabled,
  onChangeName,
  onConfirm,
  onInputFocus,
  onInputBlur,
  onInputPress,
  styles,
  style,
  keyboardLiftStyle,
  inputRef,
  alignSide,
}: Props) {
  const alignStart = !!alignSide;
  const sideAlign = alignSide === "end" ? "flex-end" : "flex-start";
  const { t } = useTranslation();
  const { sz } = useScale();
  const namePlateStyles = useScaledStyles(basePlateStyles);
  const ctaWrapStyles = useScaledStyles(baseCtaWrapStyles);
  const isNameValid =
    playerName.trim().length >= 3 && playerName.trim().length <= 8;
  const isLocked = !hero.unlocked;

  // Locked: what it takes — a price, games to play, or the price when either works.
  const unlock = unlockOf(hero);
  const price = useLocalizedPrice(
    unlock.storeProductId,
    unlock.discountPrice ?? unlock.price ?? hero.price,
  );
  const lockedTitle =
    unlock.mode === "ACTION" && unlock.action
      ? t("lock_progress_cta", {
          current: Math.min(unlock.action.progress, unlock.action.target),
          target: unlock.action.target,
        })
      : t("lock_buy_cta", { price });
  const ctaTitle = isLocked
    ? lockedTitle
    : isNaming
      ? t("done_btn")
      : t("this_is_me");

  const ctaDisabled = disabled || (isNaming && !isNameValid);

  return (
    <Animated.View
      style={[
        styles.heroFooterWrap,
        style,
        alignStart && { alignItems: sideAlign },
        keyboardLiftStyle,
      ]}
    >
      <View style={[styles.namePlateShadow, { width: "100%" }]}>
        <LinearGradient
          colors={["#FFF7EC", "#F3E1C8"]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[
            styles.namePlate,
            namePlateStyles.plate,
            alignStart && { maxWidth: "100%", marginHorizontal: 0 },
          ]}
        >
          <View
            style={[namePlateStyles.textBlock, { opacity: isNaming ? 0 : 1 }]}
            pointerEvents={isNaming ? "none" : "auto"}
          >
            <CustomText
              variant="h5-headline"
              className="text-center"
              textColor="#592410"
            >
              {hero.name.toUpperCase()}
            </CustomText>

            <View style={styles.nameDivider} />

            <CustomText
              variant="p"
              className="text-center w-full"
              textColor="#762a05"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
            >
              {hero.description}
            </CustomText>
          </View>

          <View
            style={[namePlateStyles.inputLayer, { opacity: isNaming ? 1 : 0 }]}
            pointerEvents={isNaming ? "auto" : "none"}
          >
            <CustomInput
              ref={inputRef}
              value={playerName}
              onChangeText={onChangeName}
              onFocus={onInputFocus}
              onBlur={onInputBlur}
              onPressIn={onInputPress}
              maxLength={8}
              autoFocus={false}
              unstyled
              // The game's own keyboard is used instead of the device one.
              showSoftInputOnFocus={false}
              style={namePlateStyles.input}
              editable={!disabled}
              returnKeyType="done"
              onSubmitEditing={onConfirm}
            />
          </View>
        </LinearGradient>
      </View>

      <View
        style={[
          styles.heroCtaWrap,
          ctaWrapStyles.wrap,
          alignStart && {
            paddingHorizontal: 0,
            maxWidth: sz(TABLET_BUTTON_MAX_WIDTH),
            alignSelf: sideAlign,
          },
        ]}
      >
        <CustomButton
          title={ctaTitle}
          btnSize="md"
          fontSize="md"
          fullWidth
          horizontalPadding={28}
          onPress={onConfirm}
          disabled={ctaDisabled}
          backgroundImage={backgrounds.bg026}
          shadowColor="#005f07"
        />
      </View>
    </Animated.View>
  );
}

const basePlateStyles = StyleSheet.create({
  plate: {
    position: "relative",
    width: "100%",
    maxWidth: "90%",
    marginHorizontal: "auto",
  },
  textBlock: {
    width: "100%",
    alignItems: "center",
  },
  inputLayer: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  input: {
    width: "100%",
    minHeight: 56,
    fontSize: 28,
    textAlign: "center",
  },
});

const baseCtaWrapStyles = StyleSheet.create({
  wrap: {
    width: "100%",
    paddingHorizontal: 16,
  },
});
