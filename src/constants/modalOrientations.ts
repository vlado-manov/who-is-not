import type { ModalProps } from "react-native";

/**
 * iOS: a React Native <Modal> only allows portrait unless told otherwise, so
 * opening one on a landscape iPad rotates the whole app. List every
 * orientation; Info.plist still keeps phones portrait-only.
 */
export const MODAL_ORIENTATIONS: ModalProps["supportedOrientations"] = [
  "portrait",
  "portrait-upside-down",
  "landscape",
  "landscape-left",
  "landscape-right",
];
