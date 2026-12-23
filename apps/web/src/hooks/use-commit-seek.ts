import { useCallback } from 'react';
import {
  emitCurrentTimeSync,
  firePlaybackCommand,
  isPlaybackSyncConnected,
} from '@/lib/playback/sync/playback-sync';
import { usePlayerStore } from '@/stores/player-store/player.store';

/** Seconds moved by one arrow key press on a progress slider. */
export const SEEK_KEY_STEP = 5;

/** Tells the other devices where playback was moved to. */
export function useCommitSeek() {
  const { currentTrack, playbackVersion } = usePlayerStore();

  return useCallback(
    (time: number) => {
      if (!isPlaybackSyncConnected() || !currentTrack || playbackVersion === 0) return;
      firePlaybackCommand(emitCurrentTimeSync(time), 'emitCurrentTimeSync');
    },
    [currentTrack, playbackVersion],
  );
}
