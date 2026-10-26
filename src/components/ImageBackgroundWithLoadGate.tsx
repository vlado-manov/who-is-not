// ImageBackgroundWithLoadGate
// По подразбиране: съдържанието САМО след като background изображението е заредено (onLoad).
// `showChildrenWhileLoading`: съдържанието е върху слой над картинката — без черен кадър при навигация към екран с вече познат asset.
import React, { useState, useCallback } from "react";
import {
  ImageBackground,
  View,
  StyleSheet,
  ImageBackgroundProps,
} from "react-native";
import { BlurView } from "expo-blur";

function containerWrapperStyle(
  style: ImageBackgroundProps["style"] | undefined,
): ImageBackgroundProps["style"] {
  const flat = StyleSheet.flatten(style);
  // `flex: 1` + `position: 'absolute'` (e.g. StyleSheet.absoluteFill) makes Yoga still
  // count this view in flex layout and can collapse a sibling `SafeAreaView` to height 0.
  if (flat?.position === "absolute") {
    return style;
  }
  return [{ flex: 1 }, style];
}

type Props = Omit<ImageBackgroundProps, "onLoad"> & {
  /** Fallback при грешка – показваме съдържанието след timeout */
  loadTimeoutMs?: number;
  /**
   * Children render веднага в overlay; фонът се появява при onLoad.
   * Ползвай при екрани с честа навигация и същия `source`, за да няма черен blink.
   */
  showChildrenWhileLoading?: boolean;
  /** Под слоя с изображението (по подразбиране #000, или transparent с showChildrenWhileLoading). */
  underlayColor?: string;
  /** Изключва размития overlay (по подразбиране е включен). */
  noBlur?: boolean;
  /** How strong the blur over the picture is (default 10). */
  blurIntensity?: number;
};

export default function ImageBackgroundWithLoadGate({
  children,
  style,
  loadTimeoutMs = 5000,
  showChildrenWhileLoading = false,
  underlayColor,
  noBlur = false,
  blurIntensity = 10,
  ...rest
}: Props) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  const onLoad = useCallback(() => {
    setLoaded(true);
  }, []);

  const onError = useCallback(() => {
    setErrored(true);
    setLoaded(true);
  }, []);

  React.useEffect(() => {
    if (loaded) return;
    const t = setTimeout(() => setLoaded(true), loadTimeoutMs);
    return () => clearTimeout(t);
  }, [loaded, loadTimeoutMs]);

  const imageReady = loaded || errored;

  if (showChildrenWhileLoading) {
    const bgUnderlay = underlayColor ?? "transparent";
    return (
      <View style={containerWrapperStyle(style)}>
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: bgUnderlay, zIndex: 0 },
          ]}
        />
        <ImageBackground
          {...rest}
          style={[
            StyleSheet.absoluteFill,
            { opacity: imageReady ? 1 : 0, zIndex: 1 },
          ]}
          onLoad={onLoad}
          onError={onError}
        />
        {!noBlur && (
          <BlurView
            intensity={blurIntensity}
            tint="dark"
            style={[StyleSheet.absoluteFill, { zIndex: 2 }]}
            pointerEvents="none"
          />
        )}
        <View
          style={[StyleSheet.absoluteFill, { zIndex: 3 }]}
          pointerEvents="box-none"
        >
          {children}
        </View>
      </View>
    );
  }

  const showContent = imageReady;
  return (
    <View style={containerWrapperStyle(style)}>
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: underlayColor ?? "#000",
            zIndex: 0,
          },
        ]}
      />
      <ImageBackground
        {...rest}
        style={[
          StyleSheet.absoluteFill,
          { opacity: showContent ? 1 : 0, zIndex: 1 },
        ]}
        onLoad={onLoad}
        onError={onError}
      >
        {!noBlur && (
          <BlurView
            intensity={blurIntensity}
            tint="dark"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        )}
        {showContent ? children : null}
      </ImageBackground>
    </View>
  );
}
