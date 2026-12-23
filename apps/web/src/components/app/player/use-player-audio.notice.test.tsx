import { PlayerState, usePlayerStore } from '@/stores/player-store/player.store';
import { testQueueItem } from '@/test-utils/queue-test-fixtures';
import { customRender } from '@repo/testing/web';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Toaster, toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlayerAudio } from './use-player-audio';

// Unlike use-player-audio.test.ts this renders the real toaster: the notice is not dismissible, and
// sonner ignores some buttons on such a toast.

vi.mock('@/stores/player-store/player.store', () => ({
  usePlayerStore: Object.assign(vi.fn(), {
    subscribe: vi.fn(() => vi.fn()),
    getState: vi.fn(() => usePlayerStore()),
  }),
}));
vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => ({ accessToken: 'test-token' }) }));
vi.mock('@/lib/playback/sync/playback-sync', () => ({
  emitCurrentTimeSync: vi.fn(),
  firePlaybackCommand: vi.fn(),
  isPlaybackSyncConnected: () => false,
}));

function PlayerAudio() {
  const { audioRef, handleStreamError } = usePlayerAudio();
  return (
    <>
      <audio ref={audioRef} data-testid="audio" onError={handleStreamError} />
      <Toaster />
    </>
  );
}

describe('usePlayerAudio interrupted playback notice', () => {
  const nextTrack = vi.fn();
  const resume = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    // Offline, so the first stream error is final: no MP3 fallback attempt
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(usePlayerStore).mockReturnValue({
      currentTrack: { id: 'track-1' },
      isPlaying: false,
      volume: 1,
      currentTime: 0,
      playbackVersion: 0,
      activeDeviceId: '',
      localPlaybackDeviceId: '',
      quality: 'auto',
      history: [],
      repeatMode: 'off',
      isShuffled: false,
      queue: [testQueueItem()],
      setCurrentTime: vi.fn(),
      setDuration: vi.fn(),
      setAvailableQualities: vi.fn(),
      pause: vi.fn(),
      nextTrack,
      resume,
    } as unknown as PlayerState);
  });

  afterEach(() => {
    toast.dismiss();
    // Unmount while the media element is still stubbed
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('skips to the next track and takes the notice away', async () => {
    customRender(<PlayerAudio />);
    fireEvent.error(screen.getByTestId('audio'));

    fireEvent.click(await screen.findByRole('button', { name: 'Skip' }));

    expect(nextTrack).toHaveBeenCalledOnce();
    expect(resume).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByText('Playback interrupted')).not.toBeInTheDocument());
  });
});
