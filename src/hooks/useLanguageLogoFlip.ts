// src/hooks/useLanguageLogoFlip.ts
import { useEffect, useRef, useState } from "react";
import { Animated, Easing } from "react-native";

/**
 * A playful logo swap when the language changes: the logo squashes and turns
 * away, switches to the new language's picture at the edge, then springs back
 * with a pop and a little wobble. Any other source change (e.g. the sound
 * on/off logo) swaps instantly.
 *
 * Returns the logo to show and a transform to put on the element that shows it.
 */
export function useLanguageLogoFlip<T>(logoSource: T, language: string) {
  const [shownLogo, setShownLogo] = useState(logoSource);
  const flip = useRef(new Animated.Value(0)).current; // 0 → 1: turned away
  const pop = useRef(new Animated.Value(1)).current;
  const wobble = useRef(new Animated.Value(0)).current;
  /** A softer hop for whatever sits behind the logo (e.g. the menu burst). */
  const backHop = useRef(new Animated.Value(0)).current;
  const lastLang = useRef(language);

  useEffect(() => {
    if (lastLang.current === language) {
      setShownLogo(logoSource);
      return;
    }
    lastLang.current = language;
    flip.stopAnimation();
    pop.stopAnimation();
    wobble.stopAnimation();
    backHop.stopAnimation();
    // The backdrop bounces softly while the logo flips.
    Animated.sequence([
      Animated.timing(backHop, {
        toValue: 1,
        duration: 130,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(backHop, { toValue: 0, friction: 4, tension: 140, useNativeDriver: true }),
    ]).start();
    Animated.parallel([
      Animated.timing(flip, {
        toValue: 1,
        duration: 120,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(pop, {
        toValue: 0.75,
        duration: 120,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShownLogo(logoSource);
      flip.setValue(-1);
      Animated.parallel([
        // Back in place fast: a quick, firm turn-in and a short pop.
        Animated.timing(flip, {
          toValue: 0,
          duration: 110,
          easing: Easing.out(Easing.back(1.6)),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(pop, { toValue: 1.12, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.spring(pop, { toValue: 1, friction: 6, tension: 320, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.delay(40),
          Animated.timing(wobble, { toValue: 1, duration: 50, useNativeDriver: true }),
          Animated.timing(wobble, { toValue: -0.6, duration: 70, useNativeDriver: true }),
          Animated.timing(wobble, { toValue: 0, duration: 50, useNativeDriver: true }),
        ]),
      ]).start();
    });
  }, [logoSource, language, flip, pop, wobble, backHop]);

  const transform = [
    { perspective: 800 },
    {
      rotateY: flip.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: ["-90deg", "0deg", "90deg"],
      }),
    },
    {
      rotateZ: wobble.interpolate({
        inputRange: [-1, 1],
        outputRange: ["-7deg", "7deg"],
      }),
    },
    { scale: pop },
  ];

  /** Softer than the logo: a small lift and grow, for the art behind it. */
  const backdropTransform = [
    { translateY: backHop.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) },
    { scale: backHop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) },
  ];

  return { shownLogo, transform, backdropTransform };
}
