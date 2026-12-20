import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/playback/sync/playback-sync', () => ({
  afterLocalPlaybackMutation: vi.fn(),
  afterLocalPlaybackMutationWithClaim: vi.fn(),
  syncPlayingStateToServer: vi.fn(),
  isPlaybackSyncConnected: vi.fn(() => false),
}));

import { createTrack, resetPlayerStore } from './player-store.test-helpers';
import { usePlayerStore } from './player.store';

describe('player.store', () => {
  beforeEach(() => {
    resetPlayerStore();
  });

  it('exposes initial playback state', () => {
    const s = usePlayerStore.getState();
    expect(s.currentTrack).toBeNull();
    expect(s.isPlaying).toBe(false);
    expect(s.repeatMode).toBe('off');
    expect(s.queue).toEqual([]);
  });

  it('drops the legacy persisted track and retains player preferences', async () => {
    const storage = usePlayerStore.persist.getOptions().storage;
    const setItem = vi.fn();
    usePlayerStore.persist.setOptions({
      storage: {
        getItem: async () => ({
          version: 0,
          state: {
            currentTrack: createTrack('account-a-track'),
            volume: 0.4,
            quality: 'auto',
            repeatMode: 'off',
          },
        }),
        setItem,
        removeItem: vi.fn(),
      },
    });
    try {
      await usePlayerStore.persist.rehydrate();

      expect(usePlayerStore.getState()).toMatchObject({ currentTrack: null, volume: 0.4 });
      expect(setItem).toHaveBeenLastCalledWith('player-storage', {
        version: 1,
        state: { volume: 0.4, quality: 'auto', repeatMode: 'off' },
      });
    } finally {
      usePlayerStore.persist.setOptions({ storage });
    }
  });
});
