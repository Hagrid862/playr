import { ZodUser } from '@repo/contracts';
import { toast } from 'sonner';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { requestTokenRefresh } from '../lib/refresh-request';
import { endSession, getSessionSignal, rememberNavigationOwner } from '../lib/session-boundary';
import { loadAccountSearch } from './search-preferences.store';
import { idbStorage } from './idb-storage';
import { useLibraryStore } from './library.store';
import { usePlayerStore } from './player-store/player.store';

export interface AuthState {
  accessToken: string | null;
  user: ZodUser | null;
  isAuthenticated: boolean;
  /** Set by persist middleware when IndexedDB rehydration completes. Not persisted. */
  _hasHydrated: boolean;
  sessionVersion: number;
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
  const session = getSessionSignal();
  try {
    const res = await requestTokenRefresh(API_URL, session);
    if (session.aborted) return;
    if (res.ok) {
      const token = (await res.json()).data?.accessToken;
      if (token && !session.aborted) useAuthStore.getState().updateAccessToken(token);
    } else if (res.status === 401 || res.status === 403) {
      // Same outcome as a failed refresh in the API client: clear user data and say why.
      useAuthStore.getState().logout();
      toast.error('Session expired');
    }
  } catch {
    // API unreachable: stay as-is, a later request will try to refresh again.
  }
}

function resetAccountData(userId: string | null) {
  endSession();
  useLibraryStore.getState().clearLibrary();
  usePlayerStore.getState().resetForLogout();
  rememberNavigationOwner(userId);
  void loadAccountSearch(userId);
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      user: null,
      isAuthenticated: false,
      _hasHydrated: false,
      sessionVersion: 0,
      setAuth: (user, accessToken) => {
        if (!get().isAuthenticated || get().user?.id !== user.id) {
          resetAccountData(user.id);
          set(({ sessionVersion }) => ({
            user,
            accessToken,
            isAuthenticated: true,
            sessionVersion: sessionVersion + 1,
          }));
        } else {
          set({ user, accessToken, isAuthenticated: true });
        }
      },
      setUnauthenticatedUser: (user) => {
        get().logout();
        set({ user });
      },
      updateAccessToken: (accessToken) => set({ accessToken }),
      logout: () => {
        resetAccountData(null);
        set(({ sessionVersion }) => ({
          user: null,
          accessToken: null,
          isAuthenticated: false,
          sessionVersion: sessionVersion + 1,
        }));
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
          const session = getSessionSignal();
          void restoreSessionFromCookie()
            .then(async () => {
              if (session.aborted) return;
              rememberNavigationOwner(state.user?.id ?? null);
              await loadAccountSearch(state.user?.id ?? null);
            })
            .finally(finish);
        } else {
          rememberNavigationOwner(null);
          finish();
        }
      },
    },
  ),
);
