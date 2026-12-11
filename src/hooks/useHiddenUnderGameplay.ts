import { useContext, useEffect, useState } from "react";
import {
  NavigationContext,
  type NavigationProp,
  type ParamListBase,
} from "@react-navigation/native";

/** Root routes that cover the whole app while a game is played. */
const GAMEPLAY_ROOT_ROUTES = new Set<string>(["Game", "CamGame"]);

/**
 * Wait before pausing, so a screen that is only sliding out (and unmounts
 * right after) never changes while it can still be seen.
 */
const PAUSE_DELAY_MS = 1000;

function rootTopRouteName(
  navigation: NavigationProp<ParamListBase>,
): string | undefined {
  let nav: NavigationProp<ParamListBase> = navigation;
  for (let parent = nav.getParent(); parent; parent = nav.getParent()) {
    nav = parent as NavigationProp<ParamListBase>;
  }
  const state = nav.getState();
  return state?.routes?.[state.index]?.name;
}

/**
 * True while this screen stays mounted under a running game (the menu,
 * player count and hero picker stay in the root stack below `Game` /
 * `CamGame` for the whole game). Endless decorative animations on such a
 * screen use it to stop, since nobody can see them.
 *
 * Outside a navigator (e.g. the start-up curtain) it is always false, and it
 * turns false again the moment the screen is focused.
 */
export function useHiddenUnderGameplay(): boolean {
  const navigation = useContext(NavigationContext) as
    | NavigationProp<ParamListBase>
    | undefined;
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!navigation) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const clear = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const check = () => {
      clear();
      if (navigation.isFocused()) {
        setHidden(false);
        return;
      }
      timer = setTimeout(() => {
        timer = null;
        if (
          !navigation.isFocused() &&
          GAMEPLAY_ROOT_ROUTES.has(rootTopRouteName(navigation) ?? "")
        ) {
          setHidden(true);
        }
      }, PAUSE_DELAY_MS);
    };
    const offFocus = navigation.addListener("focus", check);
    const offBlur = navigation.addListener("blur", check);
    check();
    return () => {
      clear();
      offFocus();
      offBlur();
    };
  }, [navigation]);

  return hidden;
}
