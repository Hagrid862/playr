import {
  isControllingLocalAudio,
  isNoActivePlaybackDevice,
} from '@/lib/playback/playback-active-device';
import { getOrderedNextQueue } from '@/lib/playback/queue/playback-queue';
import { usePlaybackMediaSession } from '@/lib/playback/media-session/usePlaybackMediaSession';
import {
  emitCurrentTimeSync,
  firePlaybackCommand,
  isPlaybackSyncConnected,
} from '@/lib/playback/sync/playback-sync';
import { useAuthStore } from '@/stores/auth.store';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { StreamAudioQuality } from '@repo/contracts';
import { createElement, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { formatDuration, formatTimeLeft } from '@/lib/format-time';

const PLAYBACK_TIME_SYNC_INTERVAL_MS = 1500;
const STREAM_STALL_TIMEOUT_MS = 15_000;

/**
 * Hook to manage audio element synchronization with player store
 */
export function usePlayerAudio() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const timeToRestoreRef = useRef<number | null>(null);
  const lastTimeSyncAtRef = useRef<number>(0);
  const lastSyncedSecondRef = useRef<number | null>(null);
  const prevStoreTimeRef = useRef<number>(0);
  const playRequestRef = useRef(0);
  const gesturePlayRef = useRef(false);
  const {
    currentTrack,
    isPlaying,
    volume,
    currentTime,
    queue,
    isShuffled,
    quality,
    setCurrentTime,
    setDuration,
    nextTrack,
    pause,
    resume,
    history,
    repeatMode,
    setAvailableQualities,
    activeDeviceId,
    localPlaybackDeviceId,
    playbackVersion,
  } = usePlayerStore();

  const { accessToken } = useAuthStore();
  const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';

  const trackId = currentTrack?.id;
  const [attempt, setAttempt] = useState({ trackId, mp3: false });
  if (attempt.trackId !== trackId) {
    setAttempt({ trackId, mp3: false });
  }
  const [failure, setFailure] = useState<{ trackId: string; time: number } | null>(null);
  const streamFailure = failure?.trackId === trackId ? failure : null;
  const shouldOutputAudio = isControllingLocalAudio({
    isPlaybackSyncConnected: isPlaybackSyncConnected(),
    activeDeviceId,
    localPlaybackDeviceId,
  });

  const getAudioUrl = () => {
    if (!trackId) return '';
    const queryParams = new URLSearchParams();
    if (accessToken) queryParams.append('token', accessToken);
    if (quality !== 'auto') queryParams.append('quality', quality);
    if (attempt.mp3) queryParams.append('format', 'mp3');
    return `${apiBaseUrl}/library/tracks/${trackId}/stream?${queryParams.toString()}`;
  };

  const audioUrl = getAudioUrl();

  // Keep the element activated on browsers that grant playback permission per element.
  useLayoutEffect(() => {
    const audio = audioRef.current;
    if (audio && audioUrl) {
      // load() can emit a timeupdate at zero before the new metadata arrives.
      timeToRestoreRef.current ??= usePlayerStore.getState().currentTime;
      audio.load();
    }
    return () => {
      playRequestRef.current++;
      gesturePlayRef.current = false;
    };
  }, [audioUrl]);

  useLayoutEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, []);

  useEffect(() => {
    if (failure && (!streamFailure || !shouldOutputAudio)) {
      setFailure(null);
    }
  }, [failure, streamFailure, shouldOutputAudio]);

  const controlsCurrentTrack = () => {
    const local = usePlayerStore.getState();
    return (
      trackId &&
      local.currentTrack?.id === trackId &&
      isControllingLocalAudio({
        isPlaybackSyncConnected: isPlaybackSyncConnected(),
        activeDeviceId: local.activeDeviceId,
        localPlaybackDeviceId: local.localPlaybackDeviceId,
      })
    );
  };

  const recordFailure = (audio: HTMLAudioElement) => {
    if (!trackId || !controlsCurrentTrack()) return;
    const time = timeToRestoreRef.current ?? (audio.currentTime || currentTime);
    timeToRestoreRef.current = null;
    audio.pause();
    setCurrentTime(time);
    setFailure({ trackId, time });
    if (usePlayerStore.getState().isPlaying) pause();
  };

  const playAudio = (audio: HTMLAudioElement) => {
    const request = ++playRequestRef.current;
    audio.play().catch((err: unknown) => {
      if (
        playRequestRef.current !== request ||
        audioRef.current !== audio ||
        !controlsCurrentTrack() ||
        !usePlayerStore.getState().isPlaying
      )
        return;

      const name = err instanceof Error || err instanceof DOMException ? err.name : undefined;
      if (name === 'AbortError' || audio.error) return;
      if (name === 'NotAllowedError') {
        pause();
        return;
      }
      recordFailure(audio);
    });
  };

  const retryStream = () => {
    const audio = audioRef.current;
    if (!audio || !streamFailure || !controlsCurrentTrack()) return false;
    timeToRestoreRef.current = streamFailure.time;
    setCurrentTime(streamFailure.time);
    setFailure(null);
    audio.load();
    gesturePlayRef.current = true;
    resume();
    playAudio(audio);
    return true;
  };
  usePlaybackMediaSession(audioRef, retryStream);

  const canSkip = queue.length > 0 || (repeatMode === 'all' && history.length > 0);

  const skipFailedTrack = () => {
    if (!streamFailure || !controlsCurrentTrack() || !canSkip) return;
    setFailure(null);
    setAttempt({ trackId, mp3: false });
    nextTrack();
    resume();
  };

  const retryFromNotice = useEffectEvent(retryStream);
  const skipFromNotice = useEffectEvent(skipFailedTrack);
  useEffect(() => {
    if (!streamFailure || !shouldOutputAudio) return;
    const notice = toast.error('Playback interrupted', {
      duration: Infinity,
      dismissible: false,
      action: { label: 'Retry', onClick: () => retryFromNotice() },
      // An element, not `{ label, onClick }`: sonner ignores its own cancel button on a toast that
      // is not dismissible
      cancel: canSkip
        ? createElement(
            'button',
            {
              type: 'button',
              'data-button': true,
              'data-cancel': true,
              className: 'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground',
              onClick: () => skipFromNotice(),
            },
            'Skip',
          )
        : undefined,
    });
    return () => {
      toast.dismiss(notice);
    };
  }, [streamFailure, shouldOutputAudio, canSkip]);

  useEffect(() => {
    return usePlayerStore.subscribe((state, prevState) => {
      if (state.currentTrack?.id !== prevState.currentTrack?.id) {
        timeToRestoreRef.current = null;
      } else if (state.quality !== prevState.quality && audioRef.current?.readyState) {
        timeToRestoreRef.current = audioRef.current.currentTime;
      }
    });
  }, []);

  useEffect(() => {
    if (!trackId) return;
    const controller = new AbortController();

    const fetchQualities = async () => {
      try {
        const url = new URL(`${apiBaseUrl}/library/tracks/${trackId}/qualities`);

        const res = await fetch(url.toString(), {
          signal: controller.signal,
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        });

        if (controller.signal.aborted) return;
        if (!res.ok) {
          console.error(`[AppPlayer] failed to fetch qualities for ${trackId}: ${res.status}`);
          setAvailableQualities(['auto']);
          return;
        }

        const json = await res.json();
        const parsedQualities = Array.isArray(json?.data) ? json.data : [];
        const finalQualities: (StreamAudioQuality | 'auto')[] = ['auto', ...parsedQualities];

        if (!controller.signal.aborted) setAvailableQualities(finalQualities);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error(`[AppPlayer] qualities fetch error:`, err);
        setAvailableQualities(['auto']);
      }
    };

    fetchQualities();
    return () => controller.abort();
  }, [trackId, accessToken, apiBaseUrl, setAvailableQualities]);

  const failCurrentStream = useEffectEvent((audio: HTMLAudioElement) => {
    if (audioRef.current === audio && !streamFailure) recordFailure(audio);
  });

  const playFromEffect = useEffectEvent(playAudio);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!isPlaying || !shouldOutputAudio || streamFailure) {
      gesturePlayRef.current = false;
      playRequestRef.current++;
      audio.pause();
      if (isPlaying && shouldOutputAudio && streamFailure) {
        setCurrentTime(streamFailure.time);
        pause();
      }
      return;
    }
    if (!audio.src) return;

    if (gesturePlayRef.current) {
      gesturePlayRef.current = false;
      return;
    }
    playFromEffect(audio);
  }, [audioUrl, isPlaying, shouldOutputAudio, streamFailure, pause, setCurrentTime]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !trackId || !isPlaying || !shouldOutputAudio || streamFailure) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancelTimeout = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const onWaiting = () => {
      timer ??= setTimeout(() => failCurrentStream(audio), STREAM_STALL_TIMEOUT_MS);
    };
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', cancelTimeout);
    if (audio.readyState < 3) onWaiting();
    return () => {
      cancelTimeout();
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', cancelTimeout);
    };
  }, [audioUrl, trackId, isPlaying, shouldOutputAudio, streamFailure]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [audioUrl, volume]);

  // Seek: only apply large jumps to the element (avoids stutter from queue/reorder server echoes)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || streamFailure || timeToRestoreRef.current !== null) return;
    const prev = prevStoreTimeRef.current;
    prevStoreTimeRef.current = currentTime;
    const deltaAudio = Math.abs(audio.currentTime - currentTime);
    if (deltaAudio <= 1) return;
    const storeDelta = Math.abs(currentTime - prev);
    if (storeDelta < 0.75) return;
    audio.currentTime = currentTime;
  }, [currentTime, streamFailure]);

  useEffect(() => {
    lastSyncedSecondRef.current = null;
    lastTimeSyncAtRef.current = 0;
  }, [currentTrack?.id, activeDeviceId, localPlaybackDeviceId, isPlaying]);

  const handleTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio || !shouldOutputAudio || streamFailure || timeToRestoreRef.current !== null) {
      return;
    }

    const localCurrentTime = audio.currentTime;
    setCurrentTime(localCurrentTime);

    if (
      !isPlaybackSyncConnected() ||
      !isPlaying ||
      !currentTrack ||
      isNoActivePlaybackDevice(activeDeviceId) ||
      activeDeviceId !== localPlaybackDeviceId ||
      playbackVersion === 0
    ) {
      return;
    }

    const currentSecond = Math.floor(localCurrentTime);
    const now = Date.now();
    if (
      lastSyncedSecondRef.current === currentSecond ||
      now - lastTimeSyncAtRef.current < PLAYBACK_TIME_SYNC_INTERVAL_MS
    ) {
      return;
    }

    lastSyncedSecondRef.current = currentSecond;
    lastTimeSyncAtRef.current = now;
    firePlaybackCommand(emitCurrentTimeSync(localCurrentTime), 'emitCurrentTimeSync');
  };

  const handleLoadedMetadata = () => {
    const audio = audioRef.current;
    if (!audio || !shouldOutputAudio || streamFailure) return;

    setDuration(audio.duration);
    const time = timeToRestoreRef.current ?? currentTime;
    timeToRestoreRef.current = null;
    if (time > 0 && Number.isFinite(audio.duration)) {
      audio.currentTime = Math.min(time, audio.duration);
      setCurrentTime(audio.currentTime);
    }
  };

  const handleTrackEnd = () => {
    if (!shouldOutputAudio || streamFailure) return;
    if (repeatMode === 'one') {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        playAudio(audioRef.current);
      }
      return;
    }

    const ordered = getOrderedNextQueue(queue, isShuffled);
    const hasNext = ordered.length > 0;

    if (repeatMode === 'off' && !hasNext) {
      pause();
      return;
    }

    nextTrack();
  };

  const handleStreamError = () => {
    const audio = audioRef.current;
    if (!audio || !controlsCurrentTrack() || streamFailure) return;

    if (attempt.mp3 || !navigator.onLine || audio.error?.code === 2) {
      recordFailure(audio);
      return;
    }

    timeToRestoreRef.current ??= audio.currentTime || currentTime;
    setAttempt({ ...attempt, mp3: true });
  };

  return {
    audioRef,
    handleTimeUpdate,
    handleLoadedMetadata,
    handleTrackEnd,
    handleStreamError,
    getAudioUrl,
    formatTime: formatDuration,
    formatTimeLeft,
    nextTrack,
    isMp3FormatFallback: attempt.mp3,
  };
}
