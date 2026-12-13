// state/authStore.ts

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { IUser } from "../types/user";
import { AvatarId } from "../../assets/characters";
import { useHeroesStore } from "./useHeroesStore";
import {
  fetchMembership,
  loginWithEmailPassword,
  MembershipFields,
} from "../api/users";
import { HEROES } from "../data/heroes";
import { authApi, type UserSelf } from "../services/authApi";
import { clearSession, getSessionSync } from "../services/secureSession";

export type AuthStatus = "guest" | "loggedIn";

export type Settings = {
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  musicLevel: number;
  sfxLevel: number;
  /** After any completed game — used so Round tutorial only shows for first-time players. */
  hasCompletedAnyGame?: boolean;
  /** First-game guide (question → results → vote), kept on this device. */
  guideSeen?: string[];
  /** Old device-wide "skip" (before skips were per player): hides the whole guide. */
  guideSkipped?: boolean;
  /**
   * Who pressed "Skip" in the first-game guide: player ids on a shared phone
   * (only their own moments stop), "*" for this whole phone (online), and
   * "results" for the shared results moment.
   */
  guideSkippedBy?: string[];
  /** The online "play on a video call" tip was shown (done or skipped) on this device. */
  videoCallTipSeen?: boolean;
};

const DEFAULT_AVATAR_ID = "silent_vanessa" as AvatarId;

const rndFrom = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const rndGuestName = () => `Guest${Math.floor(10000 + Math.random() * 900000)}`;

/** Returns the slug of a random free (non-premium) hero, or the default. */
const rndFreeAvatarId = (): AvatarId => {
  const remoteHeroes = useHeroesStore.getState().heroes;
  const source = remoteHeroes.length > 0 ? remoteHeroes : HEROES;
  const freeHeroes = source.filter(
    (h) => h.free === true && h.premium !== true && !!h.profileImage,
  );
  if (freeHeroes.length === 0) return DEFAULT_AVATAR_ID;
  return rndFrom(freeHeroes).slug as AvatarId;
};

/**
 * For a logged-in user: keep the default avatar inside the free hero pool.
 */
const avatarIdForUnlocked = (unlockedCharacterIds: string[]): AvatarId => {
  if (unlockedCharacterIds.length > 0) {
    const remoteHeroes = useHeroesStore.getState().heroes;
    const heroes = remoteHeroes.length > 0 ? remoteHeroes : HEROES;
    const match = heroes.find(
      (h) =>
        unlockedCharacterIds.includes(h.id) &&
        h.free === true &&
        h.premium !== true &&
        !!h.profileImage,
    );
    if (match) return match.slug as AvatarId;
  }
  return rndFreeAvatarId();
};

function nowTs() {
  return Date.now();
}

function makeGuest(): IUser {
  const ts = nowTs();
  return {
    id: `${Math.random().toString(36).slice(2, 10)}`,
    name: rndGuestName(),
    email: undefined,
    avatarId: rndFreeAvatarId(),
    provider: undefined,
    isGuest: true,
    isPremium: false,
    purchasedProductIds: [],
    unlockedCharacterIds: [],
    lastLoggedIn: ts,
    createdAt: ts,
  };
}

/** The local user shape for what the server returned (the avatar choice stays on the device). */
export function userFromSelf(self: UserSelf, prev: IUser): IUser {
  const identity = self.identities.find((i) => i.email) ?? self.identities[0];
  const ts = nowTs();
  const lang = self.lang as IUser["lang"] | undefined;
  return {
    ...prev,
    id: self.id,
    name: self.name,
    email: identity?.email ?? undefined,
    provider: identity ? (identity.provider.toLowerCase() as "apple" | "google") : undefined,
    isGuest: self.isGuest,
    lang: lang ?? prev.lang,
    ...membershipOf(self),
    storeAccountToken: self.storeAccountToken,
    isDeveloper: self.isDeveloper === true,
    identities: self.identities,
    lastLoggedIn: ts,
  };
}

type AuthStore = {
  authStatus: AuthStatus;
  user: IUser;
  settings: Settings;

  signInAsGuest: () => void;
  /** Puts a server user (guest or account) into the store. */
  applyUserSelf: (self: UserSelf) => void;
  /** Local-only guest, used when the server cannot be reached while leaving an account. */
  resetToLocalGuest: () => void;
  signInEmailPassword: (email: string, password: string) => Promise<void>;

  updateName: (name: string) => void;
  updateAvatar: (avatarId: AvatarId) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  /** Shallow-merge a partial user update (or a function that receives the current user). */
  patchUser: (
    patch: Partial<IUser> | ((prev: IUser) => Partial<IUser>),
  ) => void;
  /** Re-reads membership and bought heroes from the backend (users it knows). */
  refreshEntitlements: () => Promise<void>;
  /**
   * The token store purchases are tied to. A device guest is put on the
   * backend first; a signed-in session from before tokens existed gets null
   * (signing in again returns it).
   */
  ensureStoreAccountToken: () => Promise<string | null>;
};

/** Known to the backend: signed in, or a guest that was registered for a purchase. */
function isBackendUser(user: IUser): boolean {
  return !!user.id && (!user.isGuest || !!user.storeAccountToken);
}

/** The membership part of a backend user response, as stored on the user. */
function membershipOf(res: MembershipFields): Partial<IUser> {
  return {
    isPremium: res.isPremium,
    premiumTier: res.premiumTier ?? (res.isPremium ? "PREMIUM" : "NONE"),
    premiumLifetime: res.premiumLifetime ?? false,
    premiumExpiresAt: res.premiumExpiresAt ?? null,
    premiumManageable: res.premiumManageable ?? false,
    hasActiveStoreSubscription: res.hasActiveStoreSubscription ?? res.premiumManageable ?? false,
    purchasedCharacterIds: res.purchasedCharacterIds ?? [],
  };
}

const DEFAULT_SETTINGS: Settings = {
  notificationsEnabled: false,
  soundEnabled: true,
  musicLevel: 0.7,
  sfxLevel: 0.8,
  hasCompletedAnyGame: false,
  guideSeen: [],
  guideSkipped: false,
  guideSkippedBy: [],
  videoCallTipSeen: false,
};

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      authStatus: "guest",
      user: makeGuest(),
      settings: DEFAULT_SETTINGS,

      signInAsGuest: () => set({ user: makeGuest(), authStatus: "guest" }),
      applyUserSelf: (self) => {
        const user = userFromSelf(self, get().user);
        set({ user, authStatus: user.isGuest ? "guest" : "loggedIn" });
      },
      resetToLocalGuest: () => set({ user: makeGuest(), authStatus: "guest" }),
      signInEmailPassword: async (email, password) => {
        const res = await loginWithEmailPassword(email, password);
        await clearSession();
        const createdAt = Date.parse(res.createdAt);
        const lastLoggedIn = Date.parse(res.lastLoggedIn);
        set({
          authStatus: "loggedIn",
          user: {
            id: res.id,
            name: res.name,
            email: res.email ?? undefined,
            avatarId: avatarIdForUnlocked(res.unlockedCharacterIds ?? []),
            provider: "local",
            isGuest: false,
            ...membershipOf(res),
            lang: (res.lang as "bg" | "en" | "fr" | "es" | undefined) ?? "en",
            purchasedProductIds: res.purchasedProductIds ?? [],
            unlockedCharacterIds: res.unlockedCharacterIds ?? [],
            storeAccountToken: res.storeAccountToken,
            lastLoggedIn: Number.isFinite(lastLoggedIn)
              ? lastLoggedIn
              : nowTs(),
            createdAt: Number.isFinite(createdAt) ? createdAt : nowTs(),
            customQuestions: [],
            purchases: [],
            achievements: [],
          },
        });
      },

      updateName: (name) => {
        set({ user: { ...get().user, name } });
        if (getSessionSync()) void authApi.updateMe({ name }).catch(() => {});
      },
      updateAvatar: (avatarId) => set({ user: { ...get().user, avatarId } }),
      updateSettings: (patch) =>
        set({ settings: { ...get().settings, ...patch } }),
      patchUser: (patch) => {
        const current = get().user;
        const delta = typeof patch === "function" ? patch(current) : patch;
        set({ user: { ...current, ...delta } });
      },
      refreshEntitlements: async () => {
        const { user } = get();
        if (user.provider === "local") {
          // Seeded dev login: no server session, membership by user id.
          if (!isBackendUser(user)) return;
          try {
            const res = await fetchMembership(user.id);
            if (get().user.id !== user.id) return;
            set({ user: { ...get().user, ...membershipOf(res) } });
          } catch {
            // Offline: keep what we have.
          }
          return;
        }
        const { syncSession } = await import("../services/sessionManager");
        await syncSession();
      },
      ensureStoreAccountToken: async () => {
        if (!get().user.storeAccountToken) {
          const { syncSession } = await import("../services/sessionManager");
          await syncSession();
        }
        return get().user.storeAccountToken ?? null;
      },
    }),
    {
      name: "auth-store",
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persisted, current) => {
        if (!persisted) return current;
        const p = persisted as Partial<AuthStore>;
        const merged: AuthStore = {
          ...current,
          ...p,
          user: p.user ? { ...current.user, ...p.user } : current.user,
          settings: p.settings
            ? { ...current.settings, ...p.settings }
            : current.settings,
        };
        merged.authStatus = merged.user?.isGuest ? "guest" : "loggedIn";
        return merged;
      },
      partialize: (s) => ({
        authStatus: s.authStatus,
        user: s.user,
        settings: s.settings,
      }),
      version: 1,
    },
  ),
);
