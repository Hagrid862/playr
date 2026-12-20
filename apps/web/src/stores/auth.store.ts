import { ZodUser } from '@repo/contracts';
import { toast } from 'sonner';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { requestTokenRefresh } from '../lib/refresh-request';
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
 * Network/API outages keep the user signed in without a token; the next request retries refresh.
 */
export async function restoreSessionFromCookie(): Promise<void> {
  try {
    const res = await requestTokenRefresh(API_URL);
    if (res.ok) {
      const token = (await res.json()).data?.accessToken;
      if (token) useAuthStore.getState().updateAccessToken(token);
    } else if (res.status === 401 || res.status === 403) {
      // Same outcome as a failed refresh in the API client: clear user data and say why.
      useAuthStore.getState().logout();
      toast.error('Session expired');
    }
  } catch {
    // API unreachable: stay as-is, a later request will try to refresh again.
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
