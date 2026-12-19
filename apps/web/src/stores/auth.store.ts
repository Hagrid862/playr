import { ZodUser } from '@repo/contracts';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage } from './idb-storage';
import { useLibraryStore } from './library.store';
import { usePlayerStore } from './player-store/player.store';

export interface AuthState {
  accessToken: string | null;
  user: ZodUser | null;
  isAuthenticated: boolean;
  /** Set by persist middleware when IndexedDB rehydration completes. Not persisted. */
  _hasHydrated: boolean;
  setAuth: (user: ZodUser, accessToken: string) => void;
  setUnauthenticatedUser: (user: ZodUser) => void;
  updateAccessToken: (accessToken: string) => void;
  logout: () => void;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

/**
 * The access token lives only in memory. After a reload the httpOnly refresh cookie restores it.
 * Serialised with the Web Locks API so several tabs never rotate the same cookie concurrently
 * (a second use of an already-rotated token would be treated as theft and kill the session).
 * Network/API outages keep the user signed in without a token; the next request retries refresh.
 */
export async function restoreSessionFromCookie(): Promise<void> {
  const run = async () => {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (res.ok) {
        const token = (await res.json()).data?.accessToken;
        if (token) useAuthStore.getState().updateAccessToken(token);
      } else if (res.status === 401 || res.status === 403) {
        useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false });
      }
    } catch {
      // API unreachable: stay as-is, a later request will try to refresh again.
    }
  };
  if (typeof navigator !== 'undefined' && navigator.locks) {
    await navigator.locks.request('playr-auth-refresh', run);
  } else {
    await run();
  }
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      isAuthenticated: false,
      _hasHydrated: false,
      setAuth: (user, accessToken) => set({ user, accessToken, isAuthenticated: true }),
      setUnauthenticatedUser: (user) => set({ user, isAuthenticated: false, accessToken: null }),
      updateAccessToken: (accessToken) => set({ accessToken }),
      logout: () => {
        set({ user: null, accessToken: null, isAuthenticated: false });
        useLibraryStore.getState().clearLibrary();
        usePlayerStore.getState().resetForLogout();
      },
    }),
    {
      name: 'auth-storage',
      storage: idbStorage,
      // accessToken is intentionally not persisted (see restoreSessionFromCookie).
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
      // Drop any token a previous version left in IndexedDB.
      merge: (persisted, current) => ({
        ...current,
        ...(persisted as Partial<AuthState>),
        accessToken: null,
      }),
      onRehydrateStorage: () => (state, err) => {
        const finish = () => useAuthStore.setState({ _hasHydrated: true });
        if (!err && state?.isAuthenticated) {
          void restoreSessionFromCookie().finally(finish);
        } else {
          finish();
        }
      },
    },
  ),
);
