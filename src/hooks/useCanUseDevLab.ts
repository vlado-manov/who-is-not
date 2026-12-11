import { useAuthStore } from "../store/useUserStore";

/** The developer lab is for accounts the server marked as developers (and any local dev build). */
export function useCanUseDevLab(): boolean {
  const isDeveloper = useAuthStore((s) => s.user.isDeveloper === true);
  return __DEV__ || isDeveloper;
}
