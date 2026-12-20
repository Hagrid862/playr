import type { ZodUser } from '@repo/contracts';
import { userBuilder } from '@repo/testing/builders';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restoreSessionFromCookie, useAuthStore } from './auth.store';

vi.mock('./idb-storage', () => ({
  idbStorage: {
    getItem: vi.fn().mockResolvedValue(null),
    setItem: vi.fn().mockResolvedValue(undefined),
    removeItem: vi.fn().mockResolvedValue(undefined),
  },
}));

const mockClearLibrary = vi.fn();
const mockResetForLogout = vi.fn();

vi.mock('./library.store', () => ({
  useLibraryStore: {
    getState: () => ({ clearLibrary: mockClearLibrary }),
  },
}));

vi.mock('./player-store/player.store', () => ({
  usePlayerStore: {
    getState: () => ({ resetForLogout: mockResetForLogout }),
  },
}));

const mockUser = (() => {
  const { password, ...user } = userBuilder({ id: 'user-1', username: 'testuser' });
  void password; // Omitted for ZodUser
  return user as ZodUser;
})();

describe('auth.store', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
    vi.clearAllMocks();
  });

  it('initializes with null state', () => {
    const state = useAuthStore.getState();
    expect(state.accessToken).toBeNull();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });

  it('sets auth via setAuth', () => {
    useAuthStore.getState().setAuth(mockUser, 'token-123');

    const state = useAuthStore.getState();
    expect(state.user).toEqual(mockUser);
    expect(state.accessToken).toBe('token-123');
    expect(state.isAuthenticated).toBe(true);
  });

  it('updates access token via updateAccessToken', () => {
    useAuthStore.getState().setAuth(mockUser, 'old-token');
    useAuthStore.getState().updateAccessToken('new-token');

    const state = useAuthStore.getState();
    expect(state.accessToken).toBe('new-token');
    expect(state.user).toEqual(mockUser);
  });

  it('clears state on logout', () => {
    useAuthStore.getState().setAuth(mockUser, 'token-123');
    mockClearLibrary.mockClear();
    mockResetForLogout.mockClear();
    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(state.accessToken).toBeNull();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(mockClearLibrary).toHaveBeenCalledTimes(1);
    expect(mockResetForLogout).toHaveBeenCalledTimes(1);
  });
});

describe('restoreSessionFromCookie', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stores the refreshed access token in memory only', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: { accessToken: 'fresh' } }),
      }),
    );
    await restoreSessionFromCookie();
    expect(useAuthStore.getState().accessToken).toBe('fresh');
  });

  it('signs out when the refresh cookie is rejected', async () => {
    useAuthStore.setState({ isAuthenticated: true, user: { id: 'u' } as never });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    await restoreSessionFromCookie();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it.each([200, 401])(
    'ignores a late cookie restore from the previous session (%i)',
    async (status) => {
      useAuthStore.getState().setAuth(mockUser, 'old');
      const late = Promise.withResolvers<Response>();
      const fetchStarted = Promise.withResolvers<void>();
      vi.stubGlobal(
        'fetch',
        vi.fn(() => {
          fetchStarted.resolve();
          return late.promise;
        }),
      );

      const restoring = restoreSessionFromCookie();
      await fetchStarted.promise;
      useAuthStore.getState().logout();
      useAuthStore.getState().setAuth({ ...mockUser, id: 'user-b' }, 'account-b');
      late.resolve(new Response(JSON.stringify({ data: { accessToken: 'stale' } }), { status }));
      await restoring;

      expect(useAuthStore.getState()).toMatchObject({
        user: { id: 'user-b' },
        isAuthenticated: true,
        accessToken: 'account-b',
      });
    },
  );

  it('keeps the session when the API is unreachable', async () => {
    useAuthStore.setState({ isAuthenticated: true, user: { id: 'u' } as never });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await restoreSessionFromCookie();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });
});
