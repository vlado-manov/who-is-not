// src/components/CurtainOverlay.tsx
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { useTranslation } from "react-i18next";
import { images } from "../../assets/images";
import AppImage from "./AppImage";
import WebtzarIntro from "./WebtzarIntro";
import CustomText from "./common/CustomText";
import AudioManager from "../utils/audioManager";
import { useScale } from "../utils/scale";
import {
  useWelcomeBackgroundVariant,
  WELCOME_BACKGROUND_URIS,
} from "../hooks/useWelcomeBackgroundVariant";
import {
  prefetchExpoImageUri,
  prefetchExpoImageUris,
} from "../utils/prefetchExpoImage";

const PULSE_MIN_MS = 1000;
const PULSE_CYCLE_MS = 800;
const LOGO_FADE_OUT_MS = 800;
const OVERLAY_FADE_OUT_MS = 400;
const LOADER_SEGMENT_WIDTH = 88;
const LOADER_PATTERN_COUNT = 14;

const WELCOME_LOADER_FILL_URI =
  "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/b6612c06-2e0e-45ee-8557-483d229c70a7-loader.webp";

type Props = {
  onDone: () => void;
  delayMs?: number;
  durationMs?: number;
  edgeOffset?: number;
  overshootPx?: number;
  extraPulseMs?: number;
  skipLogo?: boolean;
  preloadBeforeAnimate?: () => Promise<void>;
  mode?: "classic" | "welcomeInitial";
  preloadWithProgress?: (
    onProgress: (progress: number) => void,
  ) => Promise<void>;
};

export default function CurtainOverlay({
  onDone,
  delayMs = 0,
  durationMs = 2000,
  edgeOffset = 117,
  overshootPx = 120,
  extraPulseMs = 0,
  skipLogo = false,
  preloadBeforeAnimate,
  mode = "classic",
  preloadWithProgress,
}: Props) {
  const isWelcomeInitial = mode === "welcomeInitial";
  const { width: windowW, height: windowH } = useWindowDimensions();
  /** The window size can be 0 on Android before first layout — breaks logo/loader sizes. */
  const safeW = windowW > 0 ? windowW : 360;
  const safeH = windowH > 0 ? windowH : 640;
  const { selectedBackgroundUri } = useWelcomeBackgroundVariant();

  const curtainTopSource =
    typeof images.curtainTop === "string"
      ? { uri: images.curtainTop }
      : images.curtainTop;
  const curtainBottomSource =
    typeof images.curtainBottom === "string"
      ? { uri: images.curtainBottom }
      : images.curtainBottom;

  const topY = useRef(new Animated.Value(0)).current;
  const bottomY = useRef(new Animated.Value(0)).current;
  const curtainBackdropOpacity = useRef(new Animated.Value(1)).current;
  const blackOverlayOpacity = useRef(new Animated.Value(0.8)).current;
  const logoOpacity = useRef(new Animated.Value(1)).current;

  const welcomeProgress = useRef(new Animated.Value(0)).current;
  const welcomeLoadingOpacity = useRef(new Animated.Value(1)).current;
  const welcomeIrisScale = useRef(new Animated.Value(1)).current;
  const welcomeIrisRadius = useRef(new Animated.Value(0)).current;

  // Tablets: a shorter, taller bar centred low on the screen (phones unchanged).
  const { s: uiScale } = useScale();
  const isTabletLoader = uiScale > 1;
  // Phones: a bit narrower (70% of the screen) and taller (44 pt) than before.
  const tabletLoaderWidth = isTabletLoader
    ? Math.round(Math.min(safeW * 0.5, 560 * uiScale * 0.7))
    : Math.round(safeW * 0.7);
  const tabletLoaderHeight = isTabletLoader ? Math.round(36 * uiScale * 1.35) : 44;
  const tabletLoaderShell = {
    left: (safeW - tabletLoaderWidth) / 2,
    right: (safeW - tabletLoaderWidth) / 2,
    bottom: isTabletLoader ? Math.round(80 * uiScale) : 80,
  };
  const tabletLoaderTrack = { height: tabletLoaderHeight };
  // The fill spans the track's inner width (6 + 2 pt borders each side).
  const loaderBarMaxWidth = Math.max(0, tabletLoaderWidth - 16);
  const loaderFillWidth = welcomeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, loaderBarMaxWidth],
  });

  const loaderOpacity = useRef(new Animated.Value(1)).current;
  const loaderPatternShift = useRef(new Animated.Value(0)).current;

  const startButtonOpacity = useRef(new Animated.Value(0)).current;
  const startButtonTranslateY = useRef(new Animated.Value(28)).current;
  const startButtonScale = useRef(new Animated.Value(0.96)).current;
  const idleBounce = useRef(new Animated.Value(0)).current;
  const idleRotate = useRef(new Animated.Value(0)).current;
  const welcomeIdleLoopsStopRef = useRef<(() => void) | null>(null);

  const { t } = useTranslation();

  const [canTouch, setCanTouch] = useState(false);
  const [imagesReady, setImagesReady] = useState(false);
  const [preloadDone, setPreloadDone] = useState(!preloadBeforeAnimate);
  const [welcomeCanStart, setWelcomeCanStart] = useState(false);
  const [welcomeLoaderVisualReady, setWelcomeLoaderVisualReady] =
    useState(false);
  const [welcomePhase, setWelcomePhase] = useState<"intro" | "loading">(
    isWelcomeInitial ? "intro" : "loading",
  );
  /** The Webtzar intro stays on top while its way out uncovers the loader. */
  const [welcomeIntroShown, setWelcomeIntroShown] = useState(isWelcomeInitial);

  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const preloadWithProgressRef = useRef(preloadWithProgress);
  preloadWithProgressRef.current = preloadWithProgress;
  const preloadBeforeAnimateRef = useRef(preloadBeforeAnimate);
  preloadBeforeAnimateRef.current = preloadBeforeAnimate;

  const stopWelcomeIdleLoops = () => {
    welcomeIdleLoopsStopRef.current?.();
    welcomeIdleLoopsStopRef.current = null;
  };

  const startWelcomeIdleLoops = () => {
    stopWelcomeIdleLoops();
    idleBounce.setValue(0);
    idleRotate.setValue(0);
    const bounceLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(idleBounce, {
          toValue: -7,
          duration: 320,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(idleBounce, {
          toValue: 0,
          duration: 380,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(idleBounce, {
          toValue: -4,
          duration: 220,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(idleBounce, {
          toValue: 0,
          duration: 320,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(900),
      ]),
    );
    const rotateLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(idleRotate, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(idleRotate, {
          toValue: -1,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    bounceLoop.start();
    rotateLoop.start();
    welcomeIdleLoopsStopRef.current = () => {
      bounceLoop.stop();
      rotateLoop.stop();
    };
  };

  useEffect(() => {
    if (!isWelcomeInitial) {
      const curtainTopUrl =
        typeof images.curtainTop === "string"
          ? images.curtainTop
          : (images.curtainTop as { uri?: string })?.uri;
      const curtainBottomUrl =
        typeof images.curtainBottom === "string"
          ? images.curtainBottom
          : (images.curtainBottom as { uri?: string })?.uri;
      const urls = [curtainTopUrl, curtainBottomUrl].filter((u): u is string =>
        Boolean(u),
      );
      Promise.all(urls.map((u) => prefetchExpoImageUri(u)))
        .then(() => setImagesReady(true))
        .catch(() => setImagesReady(true));
    }
  }, [isWelcomeInitial]);

  /** The Webtzar intro starts its way out: put the loader in under it. */
  const handleWelcomeIntroReveal = () => {
    if (__DEV__) console.log("[boot] curtain: intro leaving -> loading");
    setWelcomePhase("loading");
  };

  useEffect(() => {
    if (!isWelcomeInitial) return;

    let active = true;
    const fallback = setTimeout(() => {
      if (!active) return;
      setWelcomeLoaderVisualReady(true);
    }, 10000);

    void (async () => {
      await prefetchExpoImageUris([
        ...WELCOME_BACKGROUND_URIS,
        WELCOME_LOADER_FILL_URI,
      ]);
      clearTimeout(fallback);
      if (!active) return;
      setWelcomeLoaderVisualReady(true);
    })();

    return () => {
      active = false;
      clearTimeout(fallback);
    };
  }, [isWelcomeInitial]);

  useEffect(() => {
    if (!isWelcomeInitial) return;
    if (welcomePhase !== "loading") return;

    welcomeLoadingOpacity.setValue(1);
    welcomeIrisScale.setValue(1);
    welcomeIrisRadius.setValue(0);

    loaderOpacity.setValue(1);
    loaderPatternShift.setValue(0);

    startButtonOpacity.setValue(0);
    startButtonTranslateY.setValue(28);
    startButtonScale.setValue(0.96);
    idleBounce.setValue(0);
    idleRotate.setValue(0);
    stopWelcomeIdleLoops();
    setWelcomeCanStart(false);

    let active = true;

    const setProgress = (value: number) => {
      const clamped = Math.max(0, Math.min(1, value));
      Animated.timing(welcomeProgress, {
        toValue: clamped,
        duration: 140,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    };

    const run = async () => {
      const doPreloadWithProgress = preloadWithProgressRef.current;
      const doPreloadBeforeAnimate = preloadBeforeAnimateRef.current;

      if (__DEV__) console.log("[boot] curtain: preloading assets");
      try {
        if (doPreloadWithProgress) {
          await doPreloadWithProgress((p) => {
            if (!active) return;
            setProgress(p);
          });
        } else if (doPreloadBeforeAnimate) {
          setProgress(0.1);
          await doPreloadBeforeAnimate();
          setProgress(1);
        } else {
          setProgress(1);
        }
      } catch {
        setProgress(1);
      }

      if (__DEV__)
        console.log(`[boot] curtain: preload done (active=${active})`);
      if (!active) return;
      setProgress(1);

      Animated.timing(loaderOpacity, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!active) return;
        if (!finished) {
          loaderOpacity.setValue(0);
        }
        setWelcomeCanStart(true);
        if (__DEV__) console.log("[boot] curtain: start button shown");

        Animated.parallel([
          Animated.timing(startButtonOpacity, {
            toValue: 1,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(startButtonTranslateY, {
            toValue: 0,
            speed: 14,
            bounciness: 6,
            useNativeDriver: true,
          }),
          Animated.spring(startButtonScale, {
            toValue: 1,
            friction: 7,
            tension: 100,
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (finished && active) startWelcomeIdleLoops();
        });
      });
    };

    run();

    return () => {
      active = false;
      stopWelcomeIdleLoops();
    };
  }, [isWelcomeInitial, welcomePhase]);

  useEffect(() => {
    if (!isWelcomeInitial) return;
    if (welcomePhase !== "loading") return;

    const loop = Animated.loop(
      Animated.timing(loaderPatternShift, {
        toValue: -LOADER_SEGMENT_WIDTH,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    loop.start();
    return () => {
      loop.stop();
      loaderPatternShift.setValue(0);
    };
  }, [isWelcomeInitial, loaderPatternShift, welcomePhase]);

  const handleWelcomeStart = () => {
    if (!welcomeCanStart) return;

    stopWelcomeIdleLoops();

    AudioManager.playBackground();

    if (Platform.OS === "android") {
      Animated.timing(welcomeLoadingOpacity, {
        toValue: 0,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (finished) onDoneRef.current();
      });
      return;
    }

    Animated.parallel([
      Animated.timing(welcomeLoadingOpacity, {
        toValue: 0,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(welcomeIrisScale, {
        toValue: 0.08,
        duration: 620,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(welcomeIrisRadius, {
        toValue: Math.max(safeH, safeW),
        duration: 620,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start(({ finished }) => {
      if (finished) onDoneRef.current();
    });
  };

  useEffect(() => {
    if (isWelcomeInitial) return;
    if (!imagesReady || !preloadBeforeAnimate || preloadDone) return;
    preloadBeforeAnimate()
      .then(() => setPreloadDone(true))
      .catch(() => setPreloadDone(true));
  }, [imagesReady, isWelcomeInitial, preloadBeforeAnimate, preloadDone]);

  useEffect(() => {
    if (isWelcomeInitial) return;
    if (!imagesReady || !preloadDone) return;
    if (!skipLogo) {
      AudioManager.stopBackground();
      AudioManager.stopTensionLoop();
      AudioManager.stopKeyboardLoop();
    }

    const openCurtains = (fadeBlackOverlay = false) => {
      setTimeout(() => AudioManager.playCurtainSound(), 250);
      if (!skipLogo) {
        setTimeout(() => AudioManager.playBackground(), 1000);
      }
      const anims = [
        Animated.timing(topY, {
          toValue: -safeH / 2 - overshootPx,
          duration: durationMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(bottomY, {
          toValue: safeH / 2 + overshootPx,
          duration: durationMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(curtainBackdropOpacity, {
          toValue: 0,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ];
      if (fadeBlackOverlay) {
        anims.push(
          Animated.timing(blackOverlayOpacity, {
            toValue: 0,
            duration: durationMs,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        );
      }
      Animated.parallel(anims).start(({ finished }) => {
        if (finished) onDoneRef.current();
      });
    };

    if (skipLogo) {
      logoOpacity.setValue(0);
      blackOverlayOpacity.setValue(1);
      setCanTouch(true);
      if (delayMs > 0) {
        const t = setTimeout(() => openCurtains(true), delayMs);
        return () => {
          clearTimeout(t);
        };
      }
      openCurtains(true);
      return;
    }

    const totalPulseMs = PULSE_MIN_MS + extraPulseMs;
    const pulseCycles = Math.max(3, Math.ceil(totalPulseMs / PULSE_CYCLE_MS));
    const pulseSequence = Array.from({ length: pulseCycles * 2 }, (_, i) =>
      i % 2 === 0
        ? Animated.timing(logoOpacity, {
            toValue: 0.8,
            duration: PULSE_CYCLE_MS / 2,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          })
        : Animated.timing(logoOpacity, {
            toValue: 1,
            duration: PULSE_CYCLE_MS / 2,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
    );

    const timeUntilCurtainOpen =
      totalPulseMs + LOGO_FADE_OUT_MS + OVERLAY_FADE_OUT_MS + delayMs + 800;
    let bgAfterCurtainTimer: ReturnType<typeof setTimeout> | null = null;
    const soundTimer = setTimeout(() => {
      setTimeout(() => AudioManager.playCurtainSound(), 250);
      bgAfterCurtainTimer = setTimeout(() => {
        AudioManager.playBackground();
      }, 1000);
    }, timeUntilCurtainOpen);

    const touchDelay =
      delayMs + totalPulseMs + LOGO_FADE_OUT_MS + OVERLAY_FADE_OUT_MS;
    const touchTimer = setTimeout(() => setCanTouch(true), touchDelay);

    Animated.sequence([
      Animated.sequence(pulseSequence),
      Animated.timing(logoOpacity, {
        toValue: 0,
        duration: LOGO_FADE_OUT_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(blackOverlayOpacity, {
        toValue: 0,
        duration: OVERLAY_FADE_OUT_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(delayMs),
      Animated.parallel([
        Animated.timing(topY, {
          toValue: -safeH / 2 - overshootPx,
          duration: durationMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(bottomY, {
          toValue: safeH / 2 + overshootPx,
          duration: durationMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(curtainBackdropOpacity, {
          toValue: 0,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start(({ finished }) => {
      if (finished) onDoneRef.current();
    });

    return () => {
      clearTimeout(touchTimer);
      clearTimeout(soundTimer);
      if (bgAfterCurtainTimer) {
        clearTimeout(bgAfterCurtainTimer);
      }
    };
  }, [
    blackOverlayOpacity,
    bottomY,
    curtainBackdropOpacity,
    delayMs,
    durationMs,
    extraPulseMs,
    imagesReady,
    isWelcomeInitial,
    logoOpacity,
    overshootPx,
    preloadDone,
    safeH,
    skipLogo,
    topY,
  ]);

  if (isWelcomeInitial) {
    // The gem turns while the loader's pictures come in (welcomeLoaderVisualReady).
    const introOverlay = welcomeIntroShown ? (
      <View pointerEvents="auto" style={[styles.container, styles.introLayer]}>
        <WebtzarIntro
          ready={welcomeLoaderVisualReady}
          onReveal={handleWelcomeIntroReveal}
          onDone={() => setWelcomeIntroShown(false)}
        />
      </View>
    ) : null;

    const renderWelcomeLoading = () => {
      if (!welcomeLoaderVisualReady) {
        return (
          <View
            pointerEvents="auto"
            style={[styles.container, { backgroundColor: "#000" }]}
          />
        );
      }

      if (Platform.OS === "android") {
        return (
          <View
            pointerEvents="auto"
            style={[styles.container, { backgroundColor: "#000" }]}
          >
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { opacity: welcomeLoadingOpacity },
              ]}
            >
              <AppImage
                source={{ uri: selectedBackgroundUri }}
                contentFit="cover"
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: safeW,
                  height: safeH,
                }}
              />
              <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
                <Animated.View
                  style={[styles.loaderShell, tabletLoaderShell, { opacity: loaderOpacity }]}
                >
                  <View style={[styles.loaderTrack, tabletLoaderTrack]}>
                    <View style={[styles.loaderTrackSecond, { flex: 1 }]}>
                      <Animated.View
                        style={[
                          styles.loaderFillClip,
                          { width: loaderFillWidth },
                        ]}
                      >
                        <Animated.View
                          style={[
                            styles.loaderPatternRow,
                            { transform: [{ translateX: loaderPatternShift }] },
                          ]}
                        >
                          {Array.from({ length: LOADER_PATTERN_COUNT }).map(
                            (_, idx) => (
                              <AppImage
                                key={`loader-pattern-${idx}`}
                                source={{ uri: WELCOME_LOADER_FILL_URI }}
                                contentFit="cover"
                                style={styles.loaderPatternSegment}
                              />
                            ),
                          )}
                        </Animated.View>
                      </Animated.View>
                    </View>
                  </View>
                </Animated.View>

                {welcomeCanStart && (
                  <Animated.View
                    style={[
                      styles.startButtonWrap,
                      { opacity: startButtonOpacity },
                    ]}
                    pointerEvents="none"
                  >
                    <Animated.View
                      style={{
                        transform: [
                          {
                            translateY: Animated.add(
                              startButtonTranslateY,
                              idleBounce,
                            ),
                          },
                          { scale: startButtonScale },
                          {
                            rotate: idleRotate.interpolate({
                              inputRange: [-1, 1],
                              outputRange: ["-3deg", "3deg"],
                            }),
                          },
                        ],
                      }}
                    >
                      <CustomText
                        variant="h2"
                        className="text-center"
                        textColor="#fff8e8"
                        shadow
                      >
                        {t("start_btn")}
                      </CustomText>
                    </Animated.View>
                  </Animated.View>
                )}
                {/* Full-screen tap target — active once loading is done */}
                {welcomeCanStart && (
                  <Pressable
                    onPress={handleWelcomeStart}
                    accessibilityRole="button"
                    accessibilityLabel={t("start_btn")}
                    style={StyleSheet.absoluteFill}
                  />
                )}
              </View>
            </Animated.View>
          </View>
        );
      }

      return (
        <Animated.View
          pointerEvents="auto"
          needsOffscreenAlphaCompositing={false}
          style={[
            styles.container,
            {
              backgroundColor: "#000",
              opacity: welcomeLoadingOpacity,
              transform: [{ scale: welcomeIrisScale }],
              borderRadius: welcomeIrisRadius,
              overflow: "hidden",
            },
          ]}
        >
          <AppImage
            source={{ uri: selectedBackgroundUri }}
            contentFit="cover"
            style={StyleSheet.absoluteFill}
          />

          <Animated.View
            style={[styles.loaderShell, tabletLoaderShell, { opacity: loaderOpacity }]}
          >
            <View style={[styles.loaderTrack, tabletLoaderTrack]}>
              <View style={[styles.loaderTrackSecond, { flex: 1 }]}>
                <Animated.View
                  style={[styles.loaderFillClip, { width: loaderFillWidth }]}
                >
                  <Animated.View
                    style={[
                      styles.loaderPatternRow,
                      { transform: [{ translateX: loaderPatternShift }] },
                    ]}
                  >
                    {Array.from({ length: LOADER_PATTERN_COUNT }).map(
                      (_, idx) => (
                        <AppImage
                          key={`loader-pattern-${idx}`}
                          source={{ uri: WELCOME_LOADER_FILL_URI }}
                          contentFit="cover"
                          style={styles.loaderPatternSegment}
                        />
                      ),
                    )}
                  </Animated.View>
                </Animated.View>
              </View>
            </View>
          </Animated.View>

          {welcomeCanStart && (
            <Animated.View
              style={[styles.startButtonWrap, { opacity: startButtonOpacity }]}
              pointerEvents="none"
            >
              <Animated.View
                style={{
                  transform: [
                    {
                      translateY: Animated.add(
                        startButtonTranslateY,
                        idleBounce,
                      ),
                    },
                    { scale: startButtonScale },
                    {
                      rotate: idleRotate.interpolate({
                        inputRange: [-1, 1],
                        outputRange: ["-3deg", "3deg"],
                      }),
                    },
                  ],
                }}
              >
                <CustomText
                  variant="h2"
                  className="text-center"
                  textColor="#fff8e8"
                  shadow
                >
                  {t("start_btn")}
                </CustomText>
              </Animated.View>
            </Animated.View>
          )}
          {/* Full-screen tap target — active once loading is done */}
          {welcomeCanStart && (
            <Pressable
              onPress={handleWelcomeStart}
              accessibilityRole="button"
              accessibilityLabel={t("start_btn")}
              style={StyleSheet.absoluteFill}
            />
          )}
        </Animated.View>
      );
    };

    return (
      <>
        {/* same spot in the tree in both phases, so the intro is not remounted */}
        {welcomePhase === "intro" ? (
          <View
            pointerEvents="auto"
            style={[styles.container, { backgroundColor: "#000" }]}
          />
        ) : (
          renderWelcomeLoading()
        )}
        {introOverlay}
      </>
    );
  }

  if (!imagesReady) {
    return (
      <View
        pointerEvents="auto"
        style={[styles.container, { backgroundColor: "#000" }]}
      />
    );
  }

  return (
    <View pointerEvents={canTouch ? "none" : "auto"} style={styles.container}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { opacity: curtainBackdropOpacity, backgroundColor: "#000" },
        ]}
      />

      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: "#000", opacity: blackOverlayOpacity, zIndex: 10 },
        ]}
      />
      <Animated.View
        style={[styles.logoWrap, { opacity: logoOpacity }]}
        pointerEvents="none"
      >
        <WebtzarIntro assembled />
      </Animated.View>

      <Animated.View
        style={[
          styles.half,
          styles.topHalf,
          { transform: [{ translateY: topY }] },
        ]}
      >
        <AppImage
          source={curtainTopSource}
          contentFit="contain"
          style={[styles.curtainImage, { bottom: -edgeOffset }]}
        />
      </Animated.View>
      <Animated.View
        style={[
          styles.half,
          styles.bottomHalf,
          { transform: [{ translateY: bottomY }] },
        ]}
      >
        <AppImage
          source={curtainBottomSource}
          contentFit="contain"
          style={[styles.curtainImage, { top: -edgeOffset }]}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
    backgroundColor: "transparent",
  },
  half: {
    position: "absolute",
    width: "100%",
    height: "50%",
    backgroundColor: "transparent",
    overflow: "visible",
  },
  topHalf: { top: 0, zIndex: 1 },
  bottomHalf: { bottom: 0, zIndex: 1 },
  curtainImage: {
    position: "absolute",
    width: "100%",
    height: "100%",
  },
  introLayer: { zIndex: 10000 },
  logoWrap: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 20,
  },
  loaderShell: {
    position: "absolute",
    left: 48,
    right: 48,
    bottom: 80,
  },
  loaderTrack: {
    width: "100%",
    height: 36,
    borderRadius: 50,
    borderWidth: 6,
    borderColor: "#532135",
    backgroundColor: "#532135",
    overflow: "hidden",
  },
  loaderTrackSecond: {
    width: "100%",
    borderRadius: 50,
    borderWidth: 2,
    borderColor: "#ffd029",
    // backgroundColor: "#ffd029",
  },
  loaderFillClip: {
    height: "100%",
    overflow: "hidden",
    borderRadius: 8,
  },
  loaderPatternRow: {
    position: "absolute",
    top: 0,
    left: 0,
    height: "100%",
    flexDirection: "row",
    alignItems: "stretch",
  },
  loaderPatternSegment: {
    width: LOADER_SEGMENT_WIDTH,
    height: "100%",
  },
  startButtonWrap: {
    position: "absolute",
    left: 32,
    right: 32,
    bottom: 80,
    alignItems: "center",
    justifyContent: "center",
  },
  startLabelPressable: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
});
