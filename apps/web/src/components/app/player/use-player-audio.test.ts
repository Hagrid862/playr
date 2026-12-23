import { emitCurrentTimeSync, isPlaybackSyncConnected } from '@/lib/playback/sync/playback-sync';
import { useAuthStore } from '@/stores/auth.store';
import { PlayerState, usePlayerStore } from '@/stores/player-store/player.store';
import { testQueueItem } from '@/test-utils/queue-test-fixtures';
import type { PlaybackTrack } from '@repo/contracts';
import { StreamAudioQuality } from '@repo/contracts';
import { customRenderHook } from '@repo/testing/web';
import { act, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast, type Action } from 'sonner';
import { usePlayerAudio } from './use-player-audio';

vi.mock('@/stores/player-store/player.store', () => ({
  usePlayerStore: Object.assign(vi.fn(), {
    subscribe: vi.fn(),
    getState: vi.fn(() => usePlayerStore()),
  }),
}));

vi.mock('@/stores/auth.store', () => ({
  useAuthStore: vi.fn(),
}));

vi.mock('@/lib/playback/sync/playback-sync', () => ({
  emitCurrentTimeSync: vi.fn(),
  firePlaybackCommand: vi.fn(() => {
    /* args evaluated at call site before mock runs; no-op */
  }),
  isPlaybackSyncConnected: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), dismiss: vi.fn() } }));

const originalFetch = globalThis.fetch;

function playbackTrackStub(id: string): PlaybackTrack {
  return {
    id,
    title: 'T',
    trackId: id,
    artists: [],
    albumName: 'A',
    albumId: 'aid',
    albumArt: null,
    duration: 100,
    explicit: false,
  };
}

function fetchJsonOk<T>(data: T) {
  return { ok: true, json: async () => data };
}

function fetchJsonErr(status: number) {
  return { ok: false, status };
}

describe('usePlayerAudio', () => {
  const setAvailableQualities = vi.fn();
  const setCurrentTime = vi.fn();
  const setDuration = vi.fn();
  const nextTrack = vi.fn();
  const pause = vi.fn();
  const resume = vi.fn();

  const defaultStore: Partial<PlayerState> = {
    currentTrack: null,
    isPlaying: false,
    volume: 0.5,
    currentTime: 0,
    playbackVersion: 0,
    activeDeviceId: '',
    localPlaybackDeviceId: '',
    quality: 'auto',
    setCurrentTime,
    setDuration,
    nextTrack,
    pause,
    resume,
    history: [],
    repeatMode: 'off',
    isShuffled: false,
    setAvailableQualities,
    queue: [],
  };

  const defaultAuthStore = { accessToken: 'test-token' };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isPlaybackSyncConnected).mockReturnValue(false);
    vi.mocked(usePlayerStore).mockReturnValue(defaultStore as PlayerState);
    (usePlayerStore.subscribe as ReturnType<typeof vi.fn>).mockReturnValue(vi.fn());
    vi.mocked(useAuthStore).mockReturnValue(defaultAuthStore as ReturnType<typeof useAuthStore>);
    global.fetch = vi.fn().mockResolvedValue(fetchJsonOk({ data: [] }));
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  describe('initialization', () => {
    it('initializes correctly', () => {
      const { result } = customRenderHook(() => usePlayerAudio());
      expect(result.current.audioRef).toBeDefined();
      expect(result.current.formatTime(65)).toBe('1:05');
      expect(result.current.formatTimeLeft(20, 100)).toBe('-1:20');
      expect(result.current.formatTimeLeft(100, 90)).toBe('-0:00');
      expect(result.current.formatTimeLeft(23, 0)).toBe('--:--');
      expect(result.current.formatTimeLeft(0, 0)).toBe('--:--');
    });
  });

  describe('quality fetch', () => {
    it('fetches qualities when track changes', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);

      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        fetchJsonOk({ data: [StreamAudioQuality.high, StreamAudioQuality.low] }),
      );

      customRenderHook(() => usePlayerAudio());

      await waitFor(() => {
        expect(setAvailableQualities).toHaveBeenCalledWith([
          'auto',
          StreamAudioQuality.high,
          StreamAudioQuality.low,
        ]);
      });
    });

    it('handles fetch qualities error', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);

      (global.fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('Network error'));

      customRenderHook(() => usePlayerAudio());

      await waitFor(() => {
        expect(setAvailableQualities).toHaveBeenCalledWith(['auto']);
      });
    });

    it('fetches qualities and handles non-array data', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);
      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        fetchJsonOk({ data: 'not an array' }),
      );
      customRenderHook(() => usePlayerAudio());
      await waitFor(() => {
        expect(setAvailableQualities).toHaveBeenCalledWith(['auto']);
      });
    });

    it('fetches qualities and handles !res.ok', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(fetchJsonErr(500));
      customRenderHook(() => usePlayerAudio());
      await waitFor(() => {
        expect(setAvailableQualities).toHaveBeenCalledWith(['auto']);
        expect(consoleSpy).toHaveBeenCalled();
      });
      consoleSpy.mockRestore();
    });
  });

  describe('getAudioUrl', () => {
    it('returns correct audio url', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: { id: 'track-1' } as unknown,
        quality: StreamAudioQuality.high,
      } as PlayerState);

      const { result } = customRenderHook(() => usePlayerAudio());
      const url = result.current.getAudioUrl();
      expect(url).toContain('/library/tracks/track-1/stream');
      expect(url).toContain('token=test-token');
      expect(url).toContain('quality=high');
    });

    it('gets correct audio URL with no token and auto quality', () => {
      vi.mocked(useAuthStore).mockReturnValue({ accessToken: null } as ReturnType<
        typeof useAuthStore
      >);
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: { id: 'track-1' } as unknown,
        quality: 'auto',
      } as PlayerState);

      const { result } = customRenderHook(() => usePlayerAudio());
      expect(result.current.getAudioUrl()).toBe(
        'http://localhost:8000/library/tracks/track-1/stream?',
      );
    });

    it('returns empty audio URL when currentTrack is null', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: null,
      } as PlayerState);
      const { result } = customRenderHook(() => usePlayerAudio());
      expect(result.current.getAudioUrl()).toBe('');
    });
  });

  describe('handleStreamError (format fallback)', () => {
    function minimalAudioElement(overrides: Partial<HTMLAudioElement> = {}): HTMLAudioElement {
      return {
        currentTime: 0,
        readyState: 0,
        src: '',
        load: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        pause: vi.fn(),
        play: vi.fn().mockResolvedValue(undefined),
        error: null,
        ...overrides,
      } as unknown as HTMLAudioElement;
    }

    it('appends format=mp3 to stream URL after first stream error', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: playbackTrackStub('track-1'),
        quality: 'auto',
      } as PlayerState);

      const { result } = customRenderHook(() => usePlayerAudio());
      expect(result.current.getAudioUrl()).toBe(
        'http://localhost:8000/library/tracks/track-1/stream?token=test-token',
      );

      (result.current.audioRef as { current: HTMLAudioElement | null }).current =
        minimalAudioElement({ currentTime: 12.5 });

      await act(async () => {
        result.current.handleStreamError();
      });

      expect(result.current.getAudioUrl()).toContain('format=mp3');
      expect(result.current.getAudioUrl()).toContain('/library/tracks/track-1/stream');
    });

    it('resets format override when track id changes', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: playbackTrackStub('track-1'),
        quality: 'auto',
      } as PlayerState);

      const { result, rerender } = customRenderHook(() => usePlayerAudio());
      (result.current.audioRef as { current: HTMLAudioElement | null }).current =
        minimalAudioElement({ currentTime: 5 });

      await act(async () => {
        result.current.handleStreamError();
      });
      expect(result.current.getAudioUrl()).toContain('format=mp3');

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: playbackTrackStub('track-2'),
        quality: 'auto',
      } as PlayerState);
      rerender();

      expect(result.current.getAudioUrl()).toBe(
        'http://localhost:8000/library/tracks/track-2/stream?token=test-token',
      );
    });

    it('pauses after the MP3 fallback fails and reloads at the saved position', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        isPlaying: true,
        currentTrack: playbackTrackStub('track-1'),
        quality: 'auto',
      } as PlayerState);

      const { result } = customRenderHook(() => usePlayerAudio());
      const audio = minimalAudioElement({
        currentTime: 25,
        duration: 100,
        error: { code: 4 } as MediaError,
      });
      result.current.audioRef.current = audio;

      await act(async () => {
        result.current.handleStreamError();
      });
      await act(async () => {
        result.current.handleStreamError();
      });

      expect(pause).toHaveBeenCalled();
      expect(setCurrentTime).toHaveBeenCalledWith(25);
      vi.mocked(audio.load).mockClear();
      const notice = vi.mocked(toast.error).mock.lastCall?.[1];
      expect(notice?.action).toMatchObject({ label: 'Retry' });

      await act(async () => {
        (notice?.action as Action).onClick({} as Parameters<Action['onClick']>[0]);
      });
      expect(audio.load).toHaveBeenCalledOnce();
      expect(audio.play).toHaveBeenCalledOnce();
      expect(result.current.audioRef.current).toBe(audio);
      audio.currentTime = 0;
      result.current.handleLoadedMetadata();
      expect(resume).toHaveBeenCalledOnce();
      expect(audio.currentTime).toBe(25);
    });

    it('plays buffered audio after going offline, then pauses and offers Skip if the stream stalls', async () => {
      vi.useFakeTimers();
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: playbackTrackStub('track-1'),
        queue: [testQueueItem()],
      } as PlayerState);
      const { result, rerender } = customRenderHook(() => usePlayerAudio());
      const audio = document.createElement('audio');
      audio.src = 'test.mp3';
      audio.currentTime = 27;
      audio.pause = vi.fn();
      audio.play = vi.fn().mockResolvedValue(undefined);
      result.current.audioRef.current = audio;
      vi.mocked(usePlayerStore).mockReturnValue({
        ...usePlayerStore.getState(),
        isPlaying: true,
      });
      rerender();

      await act(async () => {
        audio.dispatchEvent(new Event('playing'));
        window.dispatchEvent(new Event('offline'));
        await vi.advanceTimersByTimeAsync(15_000);
      });
      expect(pause).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
      await act(async () => {
        audio.dispatchEvent(new Event('waiting'));
        await vi.advanceTimersByTimeAsync(15_000);
      });
      expect(audio.pause).toHaveBeenCalled();
      expect(pause).toHaveBeenCalled();
      expect(setCurrentTime).toHaveBeenCalledWith(27);
      const skip = vi.mocked(toast.error).mock.lastCall?.[1]?.cancel as ReactElement<{
        children: string;
        onClick: () => void;
      }>;
      expect(skip.props.children).toBe('Skip');
      await act(async () => {
        skip.props.onClick();
      });
      expect(nextTrack).toHaveBeenCalledOnce();
      expect(resume).toHaveBeenCalledOnce();
    });

    it('ignores a rejected retry after switching tracks', async () => {
      const firstTrack = playbackTrackStub('track-1');
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: firstTrack,
      } as PlayerState);
      const { result, rerender } = customRenderHook(() => usePlayerAudio());
      const audio = document.createElement('audio');
      audio.src = 'test.mp3';
      audio.pause = vi.fn();
      audio.load = vi.fn();
      let rejectPlay: (error: Error) => void = vi.fn();
      audio.play = vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockImplementationOnce(
          () =>
            new Promise((_resolve, reject) => {
              rejectPlay = reject;
            }),
        )
        .mockResolvedValue(undefined);
      result.current.audioRef.current = audio;
      vi.mocked(usePlayerStore).mockReturnValue({ ...usePlayerStore.getState(), isPlaying: true });
      rerender();

      await act(async () => {
        Object.defineProperty(audio, 'error', { value: { code: 2 }, configurable: true });
        result.current.handleStreamError();
      });
      const retry = vi.mocked(toast.error).mock.lastCall?.[1]?.action as Action;
      await act(async () => retry.onClick({} as Parameters<Action['onClick']>[0]));
      expect(audio.play).toHaveBeenCalledTimes(2);
      pause.mockClear();
      vi.mocked(toast.error).mockClear();

      vi.mocked(usePlayerStore).mockReturnValue({
        ...usePlayerStore.getState(),
        currentTrack: playbackTrackStub('track-2'),
      });
      rerender();
      Object.defineProperty(audio, 'error', { value: null });
      await act(async () => rejectPlay(new Error('late rejection')));
      expect(pause).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('no-ops when audio element is missing', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: playbackTrackStub('track-1'),
        quality: 'auto',
      } as PlayerState);

      const { result } = customRenderHook(() => usePlayerAudio());
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = null;

      await act(async () => {
        result.current.handleStreamError();
      });

      expect(result.current.getAudioUrl()).toBe(
        'http://localhost:8000/library/tracks/track-1/stream?token=test-token',
      );
    });

    it('no-ops when current track is missing', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: null,
      } as PlayerState);

      const { result } = customRenderHook(() => usePlayerAudio());
      (result.current.audioRef as { current: HTMLAudioElement | null }).current =
        minimalAudioElement({ currentTime: 1 });

      await act(async () => {
        result.current.handleStreamError();
      });

      expect(result.current.getAudioUrl()).toBe('');
    });

    it('uses 0 for restore position when currentTime is not finite', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: playbackTrackStub('track-1'),
        quality: 'auto',
      } as PlayerState);

      const { result } = customRenderHook(() => usePlayerAudio());
      (result.current.audioRef as { current: HTMLAudioElement | null }).current =
        minimalAudioElement({
          currentTime: Number.NaN as unknown as number,
        });

      await act(async () => {
        result.current.handleStreamError();
      });

      expect(result.current.getAudioUrl()).toContain('format=mp3');
    });
  });

  describe('handleTrackEnd', () => {
    it('calls nextTrack on track end when repeat is off and track has a next item', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        repeatMode: 'off',
        currentTrack: playbackTrackStub('track-1'),
        queue: [
          testQueueItem({
            queueId: '01900000-0000-7000-8000-000000000b02',
            track: playbackTrackStub('track-2'),
            position: 0,
            originalPosition: 0,
          }),
        ],
      } as PlayerState);
      const { result } = customRenderHook(() => usePlayerAudio());
      result.current.handleTrackEnd();
      expect(nextTrack).toHaveBeenCalled();
      expect(pause).not.toHaveBeenCalled();
    });

    it('pauses on track end when repeat is off and current track is the last item', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        repeatMode: 'off',
        currentTrack: playbackTrackStub('track-2'),
        queue: [],
      } as PlayerState);
      const { result } = customRenderHook(() => usePlayerAudio());
      result.current.handleTrackEnd();
      expect(pause).toHaveBeenCalled();
      expect(nextTrack).not.toHaveBeenCalled();
    });

    it('calls nextTrack on track end when repeat is all and current track is last', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        repeatMode: 'all',
        currentTrack: playbackTrackStub('track-2'),
        queue: [],
      } as PlayerState);
      const { result } = customRenderHook(() => usePlayerAudio());
      result.current.handleTrackEnd();
      expect(nextTrack).toHaveBeenCalled();
      expect(pause).not.toHaveBeenCalled();
    });

    it('handles track end when repeatMode is one', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        repeatMode: 'one',
      } as PlayerState);
      const { result } = customRenderHook(() => usePlayerAudio());
      const playMock = vi.fn().mockResolvedValue(undefined);
      const audioEl = {
        currentTime: 10,
        play: playMock,
      } as unknown as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      result.current.handleTrackEnd();
      expect(audioEl.currentTime).toBe(0);
      expect(playMock).toHaveBeenCalled();
    });

    it('pauses without a stream error when the browser blocks playback', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: playbackTrackStub('track-1'),
        isPlaying: true,
        repeatMode: 'one',
      } as PlayerState);
      const { result } = customRenderHook(() => usePlayerAudio());
      const audio = {
        currentTime: 10,
        play: vi.fn().mockRejectedValue(new DOMException('Gesture required', 'NotAllowedError')),
      } as unknown as HTMLAudioElement;
      result.current.audioRef.current = audio;

      await act(async () => result.current.handleTrackEnd());
      expect(pause).toHaveBeenCalledOnce();
      expect(toast.error).not.toHaveBeenCalled();
      expect(result.current.getAudioUrl()).not.toContain('format=mp3');
    });

    it('does not log when repeat-one play rejects with AbortError', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        repeatMode: 'one',
      } as PlayerState);
      const { result } = customRenderHook(() => usePlayerAudio());
      const abortError = new Error('Aborted');
      abortError.name = 'AbortError';
      const playMock = vi.fn().mockRejectedValue(abortError);
      const audioEl = {
        currentTime: 10,
        play: playMock,
      } as unknown as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      result.current.handleTrackEnd();
      await Promise.resolve();

      expect(consoleSpy).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    it('does nothing if repeatMode is one but audioRef.current is null', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        repeatMode: 'one',
      } as PlayerState);
      const { result } = customRenderHook(() => usePlayerAudio());
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = null;

      result.current.handleTrackEnd();
      expect(nextTrack).not.toHaveBeenCalled();
    });
  });

  describe('volume and time', () => {
    it('syncs volume to audio element', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        volume: 0.5,
      } as PlayerState);
      const { result, rerender } = customRenderHook(() => usePlayerAudio());
      const audioEl = document.createElement('audio');
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        volume: 0.8,
      } as PlayerState);
      rerender();
      expect(audioEl.volume).toBe(0.8);
    });

    it('handles time update', () => {
      const { result } = customRenderHook(() => usePlayerAudio());
      const audioEl = { currentTime: 42 } as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;
      result.current.handleTimeUpdate();
      expect(setCurrentTime).toHaveBeenCalledWith(42);
    });

    it('throttles current time sync updates from active device', () => {
      vi.mocked(isPlaybackSyncConnected).mockReturnValue(true);
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: { id: 'track-1', duration: 120 } as unknown,
        isPlaying: true,
        playbackVersion: 2,
        activeDeviceId: 'device-1',
        localPlaybackDeviceId: 'device-1',
      } as PlayerState);

      const { result } = customRenderHook(() => usePlayerAudio());
      const audioEl = { currentTime: 12.2 } as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;
      const nowSpy = vi.spyOn(Date, 'now');

      nowSpy.mockReturnValue(1000);
      result.current.handleTimeUpdate();

      audioEl.currentTime = 13.4;
      nowSpy.mockReturnValue(1500);
      result.current.handleTimeUpdate();

      audioEl.currentTime = 12.9;
      nowSpy.mockReturnValue(2600);
      result.current.handleTimeUpdate();

      expect(emitCurrentTimeSync).toHaveBeenCalledTimes(1);
      nowSpy.mockRestore();
    });

    it('does not emit time sync when local client is not active device', () => {
      vi.mocked(isPlaybackSyncConnected).mockReturnValue(true);
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: { id: 'track-1', duration: 120 } as unknown,
        isPlaying: true,
        playbackVersion: 2,
        activeDeviceId: 'device-1',
        localPlaybackDeviceId: 'device-2',
      } as PlayerState);

      const { result } = customRenderHook(() => usePlayerAudio());
      const audioEl = { currentTime: 22.5 } as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      result.current.handleTimeUpdate();

      expect(setCurrentTime).not.toHaveBeenCalled();
      expect(emitCurrentTimeSync).not.toHaveBeenCalled();
    });

    it('syncs currentTime to audio element if diff > 1', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTime: 20,
      } as PlayerState);
      const { result, rerender } = customRenderHook(() => usePlayerAudio());
      const audioEl = { currentTime: 20 } as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTime: 50,
      } as PlayerState);
      rerender();
      expect(audioEl.currentTime).toBe(50);
    });

    it('does not seek when audio is within 1s of store time', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTime: 20,
      } as PlayerState);
      const { result, rerender } = customRenderHook(() => usePlayerAudio());
      const audioEl = { currentTime: 20.5 } as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;
      rerender();

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTime: 21,
      } as PlayerState);
      rerender();

      expect(audioEl.currentTime).toBe(20.5);
    });

    it('does not seek when store time changes slightly but audio is far off (guards server echo)', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTime: 0,
      } as PlayerState);
      const { result, rerender } = customRenderHook(() => usePlayerAudio());
      const audioEl = { currentTime: 0 } as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;
      rerender();

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTime: 100,
      } as PlayerState);
      rerender();
      expect(audioEl.currentTime).toBe(100);

      audioEl.currentTime = 0;
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTime: 100.5,
      } as PlayerState);
      rerender();

      expect(audioEl.currentTime).toBe(0);
    });

    it('handleTimeUpdate does nothing if audioRef.current is null', () => {
      const { result } = customRenderHook(() => usePlayerAudio());
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = null;
      result.current.handleTimeUpdate();
      expect(setCurrentTime).not.toHaveBeenCalled();
    });
  });

  describe('play and pause', () => {
    it('syncs isPlaying mapped to play/pause', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        isPlaying: false,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);
      const { result, rerender } = customRenderHook(() => usePlayerAudio());

      const playMock = vi.fn().mockResolvedValue(undefined);
      const pauseMock = vi.fn();
      const audioEl = {
        src: 'test',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        readyState: 0,
        play: playMock,
        pause: pauseMock,
      } as unknown as HTMLAudioElement;

      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        isPlaying: true,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);
      rerender();

      await waitFor(() => {
        expect(playMock).toHaveBeenCalled();
      });

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        isPlaying: false,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);
      rerender();

      expect(pauseMock).toHaveBeenCalled();
    });

    it('pauses audio if another device becomes active', async () => {
      vi.mocked(isPlaybackSyncConnected).mockReturnValue(true);
      const storeState = {
        ...defaultStore,
        isPlaying: true,
        currentTrack: playbackTrackStub('track-1'),
        activeDeviceId: 'this-device',
        localPlaybackDeviceId: 'this-device',
      };
      vi.mocked(usePlayerStore).mockReturnValue(storeState as PlayerState);

      const { result, rerender } = customRenderHook(() => usePlayerAudio());
      const pauseMock = vi.fn();
      const audioEl = {
        pause: pauseMock,
        src: 'test',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        readyState: 1,
        play: vi.fn().mockResolvedValue(undefined),
      } as unknown as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      // First trigger play
      rerender();

      // Now switch device
      vi.mocked(usePlayerStore).mockReturnValue({
        ...storeState,
        activeDeviceId: 'other-device',
      } as PlayerState);

      rerender();
      expect(pauseMock).toHaveBeenCalled();
    });

    it('keeps playing at the saved position after the access token changes', () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        currentTrack: playbackTrackStub('track-1'),
        currentTime: 32,
        isPlaying: true,
      } as PlayerState);
      const { result, rerender } = customRenderHook(() => usePlayerAudio());
      const audio = document.createElement('audio');
      audio.src = result.current.getAudioUrl();
      audio.currentTime = 32;
      Object.defineProperty(audio, 'duration', { value: 100 });
      audio.load = vi.fn(() => {
        audio.currentTime = 0;
      });
      audio.pause = vi.fn();
      audio.play = vi.fn().mockResolvedValue(undefined);
      result.current.audioRef.current = audio;

      vi.mocked(useAuthStore).mockReturnValue({
        ...defaultAuthStore,
        accessToken: 'refreshed',
      } as ReturnType<typeof useAuthStore>);
      rerender();
      result.current.handleTimeUpdate();
      expect(setCurrentTime).not.toHaveBeenCalledWith(0);
      result.current.handleLoadedMetadata();
      expect(audio.currentTime).toBe(32);
      expect(audio.load).toHaveBeenCalledOnce();
      expect(audio.play).toHaveBeenCalledOnce();
      expect(pause).not.toHaveBeenCalled();
    });

    it('handles play promise rejection (AbortError)', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        isPlaying: false,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);
      const { result, rerender } = customRenderHook(() => usePlayerAudio());

      const abortErr = new Error('AbortError');
      abortErr.name = 'AbortError';
      const playMock = vi.fn().mockRejectedValue(abortErr);
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const audioEl = {
        src: 'test',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        readyState: 1,
        play: playMock,
        load: vi.fn(),
        pause: vi.fn(),
      } as unknown as HTMLAudioElement;

      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        isPlaying: true,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);
      rerender();

      await waitFor(() => {
        expect(playMock).toHaveBeenCalled();
        expect(consoleSpy).not.toHaveBeenCalled();
      });
      consoleSpy.mockRestore();
    });

    it('pauses on a rejected play promise', async () => {
      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        isPlaying: false,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);
      const { result, rerender } = customRenderHook(() => usePlayerAudio());

      const otherErr = new Error('Other Error');
      const playMock = vi.fn().mockRejectedValue(otherErr);

      const audioEl = {
        src: 'test',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        readyState: 1,
        play: playMock,
        load: vi.fn(),
        pause: vi.fn(),
      } as unknown as HTMLAudioElement;

      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        isPlaying: true,
        currentTrack: { id: 'track-1' } as unknown,
      } as PlayerState);
      rerender();

      await waitFor(() => {
        expect(playMock).toHaveBeenCalled();
        expect(pause).toHaveBeenCalled();
      });
    });
  });

  describe('loaded metadata', () => {
    it('handles loaded metadata when timeToRestoreRef is null', () => {
      const { result } = customRenderHook(() => usePlayerAudio());
      const audioEl = { duration: 120 } as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;
      result.current.handleLoadedMetadata();
      expect(setDuration).toHaveBeenCalledWith(120);
    });

    it('does nothing if audioRef.current is null', () => {
      const { result } = customRenderHook(() => usePlayerAudio());
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = null;
      result.current.handleLoadedMetadata();
      expect(setDuration).not.toHaveBeenCalled();
    });

    it('restores time but does not play if isPlaying is false', () => {
      let subscribeCb: (state: PlayerState, prevState: PlayerState) => void = () => {};
      vi.mocked(usePlayerStore.subscribe).mockImplementation((cb) => {
        subscribeCb = cb as typeof subscribeCb;
        return vi.fn();
      });

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        isPlaying: false,
      } as PlayerState);

      const { result } = customRenderHook(() => usePlayerAudio());
      const playMock = vi.fn();
      const audioEl = {
        currentTime: 35,
        readyState: 1,
        duration: 120,
        play: playMock,
      } as unknown as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      if (subscribeCb) {
        subscribeCb!(
          { quality: 'high', currentTrack: { id: '1' } } as PlayerState,
          { quality: 'auto', currentTrack: { id: '1' } } as PlayerState,
        );
      }

      result.current.handleLoadedMetadata();
      expect(audioEl.currentTime).toBe(35);
      expect(setCurrentTime).toHaveBeenCalledWith(35);
      expect(playMock).not.toHaveBeenCalled();
    });
  });

  describe('store subscription', () => {
    it('sets timeToRestoreRef on quality change', () => {
      let subscribeCb: (state: PlayerState, prevState: PlayerState) => void = () => {};
      vi.mocked(usePlayerStore.subscribe).mockImplementation((cb) => {
        subscribeCb = cb as typeof subscribeCb;
        return vi.fn();
      });

      const { result, rerender } = customRenderHook(() => usePlayerAudio());
      const audioEl = {
        currentTime: 35,
        readyState: 1,
        duration: 120,
        play: vi.fn().mockResolvedValue(undefined),
      } as unknown as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      if (subscribeCb) {
        subscribeCb!(
          { quality: 'high', currentTrack: { id: '1' } } as PlayerState,
          { quality: 'auto', currentTrack: { id: '1' } } as PlayerState,
        );
      }

      vi.mocked(usePlayerStore).mockReturnValue({
        ...defaultStore,
        isPlaying: true,
      } as PlayerState);
      rerender();

      result.current.handleLoadedMetadata();
      expect(audioEl.currentTime).toBe(35);
      expect(setCurrentTime).toHaveBeenCalledWith(35);
      expect(audioEl.play).not.toHaveBeenCalled();
    });

    it('ignores store update if quality is the same', () => {
      let subscribeCb: (state: PlayerState, prevState: PlayerState) => void = () => {};
      vi.mocked(usePlayerStore.subscribe).mockImplementation((cb) => {
        subscribeCb = cb as typeof subscribeCb;
        return vi.fn();
      });

      const { result } = customRenderHook(() => usePlayerAudio());
      const audioEl = { currentTime: 35 } as unknown as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      if (subscribeCb) {
        subscribeCb!(
          { quality: 'auto', currentTrack: { id: '1' } } as PlayerState,
          { quality: 'auto', currentTrack: { id: '1' } } as PlayerState,
        );
      }

      result.current.handleLoadedMetadata();
      expect(audioEl.currentTime).toBe(35);
    });

    it('ignores store update if currentTrack changes', () => {
      let subscribeCb: (state: PlayerState, prevState: PlayerState) => void = () => {};
      vi.mocked(usePlayerStore.subscribe).mockImplementation((cb) => {
        subscribeCb = cb as typeof subscribeCb;
        return vi.fn();
      });

      const { result } = customRenderHook(() => usePlayerAudio());
      const audioEl = { currentTime: 35 } as unknown as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;

      if (subscribeCb) {
        subscribeCb!(
          { quality: 'high', currentTrack: { id: '2' } } as PlayerState,
          { quality: 'auto', currentTrack: { id: '1' } } as PlayerState,
        );
      }

      result.current.handleLoadedMetadata();
      expect(audioEl.currentTime).toBe(35);
    });

    it('does not set timeToRestoreRef if audioRef.current is null on store update', () => {
      let subscribeCb: (state: PlayerState, prevState: PlayerState) => void = () => {};
      vi.mocked(usePlayerStore.subscribe).mockImplementation((cb) => {
        subscribeCb = cb as typeof subscribeCb;
        return vi.fn();
      });

      const { result } = customRenderHook(() => usePlayerAudio());
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = null;

      if (subscribeCb) {
        subscribeCb!(
          { quality: 'high', currentTrack: { id: '1' } } as PlayerState,
          { quality: 'auto', currentTrack: { id: '1' } } as PlayerState,
        );
      }

      const audioEl = { currentTime: 0 } as unknown as HTMLAudioElement;
      (result.current.audioRef as { current: HTMLAudioElement | null }).current = audioEl;
      result.current.handleLoadedMetadata();
      expect(audioEl.currentTime).toBe(0);
    });
  });
});
