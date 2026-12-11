import { useEffect, useState } from "react";
import { ICharacter } from "../../../types/character";
import { Image } from "expo-image";
import type { ImageSourcePropType } from "react-native";

const preloadedHeroUris = new Set<string>();
/** Longest the hero picker waits for the hero pictures before it opens. */
const HERO_ASSETS_WAIT_MS = 6000;

function getUri(source: ImageSourcePropType | undefined) {
  if (!source || typeof source === "number") return null;
  if (Array.isArray(source)) return source[0]?.uri ?? null;
  return (source as { uri?: string }).uri ?? null;
}

export function useHeroAssets(availableHeroes: ICharacter[]) {
  const [assetsReady, setAssetsReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        if (availableHeroes.length > 0) {
          const uris: string[] = [];
          for (const hero of availableHeroes) {
            const uri = getUri(hero.main_image);
            if (uri && !preloadedHeroUris.has(uri)) {
              uris.push(uri);
            }
          }

          if (uris.length > 0) {
            // The pictures are waited for, but not forever: one that never
            // arrives must not leave the loading screen up for good. It simply
            // shows when it has loaded.
            await Promise.race([
              Promise.all(
                uris.map((uri) =>
                  Image.prefetch(uri)
                    .then(() => preloadedHeroUris.add(uri))
                    .catch(() => false)
                )
              ),
              new Promise<void>((resolve) =>
                setTimeout(() => resolve(), HERO_ASSETS_WAIT_MS),
              ),
            ]);
          }
        }
      } finally {
        mounted && setAssetsReady(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [availableHeroes]);

  return assetsReady;
}
