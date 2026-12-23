import type { ZodUser } from '@repo/contracts';
import { userBuilder } from '@repo/testing/builders';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { announceAccount } from '../lib/account-channel';
import { followOtherTabs, restoreSessionFromCookie, useAuthStore } from './auth.store';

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

describe('account changes across tabs', () => {
  const nextUser = { ...mockUser, id: 'user-2' };
  let otherTab: BroadcastChannel;
  let received: (ZodUser | null)[];
  let onSwitch: ReturnType<typeof vi.fn<(user: ZodUser | null) => void>>;
  let stopFollowing: () => void;

  /** Messages arrive in order, so a marker shows that nothing else was sent before it. */
  async function announcedByThisTab() {
    const marker = { ...mockUser, id: 'marker' };
    announceAccount(marker);
    await vi.waitFor(() => expect(received.at(-1)).toEqual(marker));
    return received.slice(0, -1).map((user) => user?.id ?? null);
  }

  function stubRefresh(response: Response | Promise<Response>) {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(Promise.resolve(response)));
  }

  const token = (accessToken: string) =>
    new Response(JSON.stringify({ data: { accessToken } }), { status: 200 });

  beforeEach(() => {
    useAuthStore.getState().logout({ announce: false });
    useAuthStore.setState({ _hasHydrated: true });
    vi.clearAllMocks();
    received = [];
    otherTab = new BroadcastChannel('playr-account');
    otherTab.onmessage = ({ data }) => received.push(data);
    onSwitch = vi.fn();
    stopFollowing = followOtherTabs(onSwitch);
  });

  afterEach(() => {
    stopFollowing();
    otherTab.close();
    vi.unstubAllGlobals();
  });

  it('announces sign-ins and sign-outs, but not a token refresh', async () => {
    useAuthStore.getState().setAuth(mockUser, 'token');
    useAuthStore.getState().updateAccessToken('refreshed');
    useAuthStore.getState().setAuth(mockUser, 'same-account');
    useAuthStore.getState().setAuth(nextUser, 'next');
    useAuthStore.getState().logout();
    useAuthStore.getState().logout();

    expect(await announcedByThisTab()).toEqual(['user-1', 'user-2', null]);
  });

  it('keeps a local sign-out to this tab when asked to', async () => {
    useAuthStore.getState().setAuth(mockUser, 'token');
    useAuthStore.getState().logout({ announce: false });

    expect(await announcedByThisTab()).toEqual(['user-1']);
  });

  it('drops the account when another tab signs out', async () => {
    useAuthStore.getState().setAuth(mockUser, 'token');
    await announcedByThisTab();
    received = [];
    vi.clearAllMocks();

    otherTab.postMessage(null);
    await vi.waitFor(() => expect(onSwitch).toHaveBeenCalledWith(null));

    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      accessToken: null,
      isAuthenticated: false,
    });
    expect(mockClearLibrary).toHaveBeenCalled();
    expect(mockResetForLogout).toHaveBeenCalled();
    expect(await announcedByThisTab()).toEqual([]);
  });

  it('moves to the account another tab signed in to', async () => {
    useAuthStore.getState().setAuth(mockUser, 'token');
    await announcedByThisTab();
    received = [];
    vi.clearAllMocks();
    const refresh = Promise.withResolvers<Response>();
    stubRefresh(refresh.promise);

    otherTab.postMessage(nextUser);
    await vi.waitFor(() => expect(onSwitch).toHaveBeenCalledWith(nextUser));

    // Nothing renders or requests data as the new account before it has a token.
    expect(useAuthStore.getState()).toMatchObject({
      user: { id: 'user-2' },
      accessToken: null,
      _hasHydrated: false,
    });
    expect(mockClearLibrary).toHaveBeenCalled();
    expect(mockResetForLogout).toHaveBeenCalled();

    refresh.resolve(token('next-token'));
    await vi.waitFor(() => expect(useAuthStore.getState()._hasHydrated).toBe(true));
    expect(useAuthStore.getState().accessToken).toBe('next-token');
    expect(await announcedByThisTab()).toEqual([]);
  });

  it('ignores another tab signing in to the same account', async () => {
    useAuthStore.getState().setAuth(mockUser, 'token');
    const { sessionVersion } = useAuthStore.getState();

    otherTab.postMessage(mockUser);
    otherTab.postMessage(null);
    await vi.waitFor(() => expect(onSwitch).toHaveBeenCalled());

    expect(onSwitch.mock.calls).toEqual([[null]]);
    expect(useAuthStore.getState().sessionVersion).toBe(sessionVersion + 1);
  });

  it('follows a change that arrives during hydration only after it', async () => {
    stopFollowing();
    vi.resetModules();
    const { idbStorage } = await import('./idb-storage');
    const stored = Promise.withResolvers<null>();
    vi.mocked(idbStorage!.getItem).mockImplementation((name) =>
      name === 'auth-storage' ? stored.promise : null,
    );
    const loading = await import('./auth.store');
    stopFollowing = loading.followOtherTabs(onSwitch);
    stubRefresh(token('next-token'));

    // A second receiver of the same message shows that the store has had it too.
    const delivered = vi.fn();
    otherTab.onmessage = delivered;
    const sender = new BroadcastChannel('playr-account');
    sender.postMessage(nextUser);
    await vi.waitFor(() => expect(delivered).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));
    expect(onSwitch).not.toHaveBeenCalled();

    stored.resolve(null);
    await vi.waitFor(() => expect(onSwitch).toHaveBeenCalledWith(nextUser));
    await vi.waitFor(() =>
      expect(loading.useAuthStore.getState()).toMatchObject({
        user: { id: 'user-2' },
        accessToken: 'next-token',
        _hasHydrated: true,
      }),
    );
    sender.close();
  });

  it('ignores the token of an account that was left while it was on the way', async () => {
    const refresh = Promise.withResolvers<Response>();
    stubRefresh(refresh.promise);
    otherTab.postMessage(nextUser);
    otherTab.postMessage(null);
    await vi.waitFor(() => expect(onSwitch).toHaveBeenCalledTimes(2));

    refresh.resolve(token('late'));
    await new Promise((resolve) => setTimeout(resolve));

    expect(useAuthStore.getState()).toMatchObject({
      accessToken: null,
      isAuthenticated: false,
      _hasHydrated: true,
    });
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
