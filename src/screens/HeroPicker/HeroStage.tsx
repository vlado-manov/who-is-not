import React, { useRef, useEffect } from "react";
import {
  View,
  Animated,
  Easing,
  Pressable,
  PanResponderInstance,
  StyleSheet,
} from "react-native";
import type { ViewInstance } from "react-native";
import { Image } from "expo-image";
import AppImage from "../../components/AppImage";
import LockBadge from "./LockBadge";
import { unlockOf } from "../../game/unlocks";
import { useScale, useScaledStyles } from "../../utils/scale";

const AnimatedImage = Animated.createAnimatedComponent(Image);
import { game_images } from "../../../assets/images";
import { ICharacter } from "../../types/character";


type Props = {
  hero: ICharacter;
  opacity: Animated.Value;
  translateX: Animated.Value | Animated.AnimatedInterpolation<number>;
  panResponder: PanResponderInstance | undefined;

  canInteract: boolean;
  previewing: boolean;
  /** True once the player has confirmed this hero. Triggers secondary image cross-fade. */
  selected?: boolean;

  onPrev: () => void;
  onNext: () => void;

  leftArrowAnim: {
    style: any;
    pressIn: () => void;
    pressOut: () => void;
  };
  rightArrowAnim: {
    style: any;
    pressIn: () => void;
    pressOut: () => void;
  };
  styles: any;
  heroScale: Animated.Value;
  /** When false, arrows are hidden (e.g. during overlap carousel animation). */
  showArrows?: boolean;
  /** The outfit button: sits 10 pt above the padlock badge's spot, moving with the hero. */
  outfitButton?: React.ReactNode;
  /** The hero picture's box, measured by the unlock celebration so it can land on it. */
  imageRef?: React.Ref<ViewInstance>;
  /** Hide the picture while the unlock celebration shows it big (it lands back here). */
  imageHidden?: boolean;
  /**
   * Resizes the hero picture box (1 = full stage, >1 overflows the stage). Done with layout, not a
   * transform, so the celebration's measurements still match. Feet stay on the floor.
   */
  imageSizeRatio?: number;
  /** Lifts the hero box this many points off the floor (negative = lower). */
  imageLift?: number;
};

export function HeroStage({
  hero,
  opacity,
  translateX,
  panResponder,
  canInteract,
  previewing,
  selected = false,
  onPrev,
  onNext,
  leftArrowAnim,
  rightArrowAnim,
  styles,
  heroScale,
  showArrows = true,
  outfitButton,
  imageRef,
  imageHidden = false,
  imageSizeRatio = 1,
  imageLift = 0,
}: Props) {
  const sizedImageBox =
    imageSizeRatio !== 1 || imageLift !== 0
      ? {
          top: undefined,
          left: `${((1 - imageSizeRatio) / 2) * 100}%` as const,
          right: `${((1 - imageSizeRatio) / 2) * 100}%` as const,
          bottom: imageLift,
          width: undefined,
          height: `${imageSizeRatio * 100}%` as const,
        }
      : null;
  const isLocked = !hero.unlocked;
  const { sz } = useScale();
  const lockStyles = useScaledStyles(baseLockStyles);

  // A light that sweeps across a locked hero every few seconds.
  const shine = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!isLocked) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shine, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(2400),
        Animated.timing(shine, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isLocked, shine]);

  // Secondary image scale-swap: main squishes away, secondary pops in
  const mainImgScale = useRef(new Animated.Value(1)).current;
  const secondaryImgScale = useRef(new Animated.Value(0)).current;
  const hasSecondary = Boolean(hero.secondaryImage);

  useEffect(() => {
    if (selected && hasSecondary) {
      Animated.parallel([
        Animated.spring(mainImgScale, {
          toValue: 0,
          speed: 22,
          bounciness: 0,
          useNativeDriver: true,
        }),
        Animated.spring(secondaryImgScale, {
          toValue: 1,
          speed: 13,
          bounciness: 9,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      mainImgScale.setValue(1);
      secondaryImgScale.setValue(0);
    }
  }, [selected, hasSecondary, hero.id, mainImgScale, secondaryImgScale]);


  return (
    <View
      style={styles.stage}
      {...(panResponder ? panResponder.panHandlers : {})}
    >
      {showArrows && (
        <Pressable
          style={[styles.arrowLeft, !canInteract && { opacity: 0.4 }]}
          disabled={!canInteract}
          hitSlop={sz(16)}
          onPressIn={leftArrowAnim.pressIn}
          onPressOut={leftArrowAnim.pressOut}
          onPress={onPrev}
        >
          <AnimatedImage
            source={game_images.leftArrow}
            style={[styles.arrowIcon, leftArrowAnim.style]}
            contentFit="contain"
          />
        </Pressable>
      )}

      {/* HERO IMAGE */}
      <Animated.View
        style={[
          styles.heroImageWrap,
          {
            opacity,
            transform: [{ translateX }, { scale: heroScale }],
          },
        ]}
      >
        {/* BASE IMAGE — scales away when secondary is shown */}
        <Animated.View
          ref={imageRef as any}
          style={[
            styles.heroImage,
            sizedImageBox,
            { transform: [{ scale: mainImgScale }] },
            imageHidden && { opacity: 0 },
          ]}
          pointerEvents="none"
        >
          <AppImage
            key={`hero-main-${hero.id}`}
            source={hero.main_image}
            contentFit="contain"
            style={{ width: "100%", height: "100%" }}
          />
        </Animated.View>

        {/* SECONDARY IMAGE — pops in with spring when hero is selected */}
        {hasSecondary && (
          <Animated.View
            style={[
              styles.heroImage,
              {
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                transform: [{ scale: secondaryImgScale }],
              },
              sizedImageBox,
            ]}
            pointerEvents="none"
          >
            <Image
              key={`hero-secondary-${hero.id}`}
              source={hero.secondaryImage as any}
              contentFit="contain"
              style={{ width: "100%", height: "100%" }}
            />
          </Animated.View>
        )}

        {/* Locked: the hero shows as a dark silhouette with a light sweeping
            across it, and a padlock badge in the corner (progress ring for
            "earn it" locks, price for "buy" locks). */}
        {/* Locked layers and the outfit button share the hero picture's box
            (smaller when imageSizeRatio < 1) so they sit on the hero, not the stage. */}
        <View
          pointerEvents="box-none"
          style={[StyleSheet.absoluteFill, sizedImageBox]}
        >
        {isLocked && !imageHidden && (
          <>
            <AppImage
              key={`hero-locked-${hero.id}-${hero.main_image ? "m" : ""}`}
              source={hero.main_image}
              contentFit="contain"
              tintColor={LOCKED_TINT}
              style={[styles.heroImage, lockStyles.silhouette]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                lockStyles.shine,
                {
                  transform: [
                    {
                      translateX: shine.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-sz(260), sz(260)],
                      }),
                    },
                    { rotate: "20deg" },
                  ],
                },
              ]}
            />
            <View pointerEvents="none" style={lockStyles.badge}>
              <LockBadge unlock={unlockOf(hero)} />
            </View>
          </>
        )}

        {/* Anchored to the padlock badge's spot (even when the look is unlocked
            and there is no badge), so it always sits just above it. */}
        {outfitButton ? (
          <View pointerEvents="box-none" style={[lockStyles.badge, lockStyles.outfitAnchor]}>
            <View pointerEvents="box-none" style={lockStyles.outfitAbove}>
              {outfitButton}
            </View>
          </View>
        ) : null}
        </View>

      </Animated.View>

      {showArrows && (
        <Pressable
          style={[styles.arrowRight, !canInteract && { opacity: 0.4 }]}
          disabled={!canInteract}
          hitSlop={sz(16)}
          onPressIn={rightArrowAnim.pressIn}
          onPressOut={rightArrowAnim.pressOut}
          onPress={onNext}
        >
          <AnimatedImage
            source={game_images.rightArrow}
            style={[styles.arrowIcon, rightArrowAnim.style]}
            contentFit="contain"
          />
        </Pressable>
      )}
    </View>
  );
}

/** Locked heroes: a deep violet silhouette, the sweeping light and the badge. */
const LOCKED_TINT = "#1C1430";
const baseLockStyles = StyleSheet.create({
  silhouette: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.86,
  },
  shine: {
    position: "absolute",
    top: -40,
    bottom: -40,
    left: "45%",
    width: 46,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  badge: {
    position: "absolute",
    top: "12%",
    right: "8%",
  },
  /** Same box as the badge (58 pt), with the outfit button 10 pt above it. */
  outfitAnchor: {
    width: 58,
    height: 58,
    alignItems: "center",
    zIndex: 5,
  },
  outfitAbove: {
    position: "absolute",
    bottom: 58 + 10,
    alignItems: "center",
  },
});
