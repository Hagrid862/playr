import { usePlayerStore } from '@/stores/player-store/player.store';
import type {
  PlaybackState,
  SetPlaybackStateRequest,
  SetPlayingStateRequest,
} from '@repo/contracts';
import {
  getFlushMicrotaskScheduled,
  getPendingPlayingWrite,
  getPendingSetStateWrite,
  getSocket,
  getWriteInFlight,
  isPlaybackSocketConnected,
  setFlushMicrotaskScheduled,
  setPendingPlayingWrite,
  setPendingSetStateWrite,
  setWriteInFlight,
} from './playback-sync.state';
import { applyStateFromServer, buildSetStateBody } from './playback-sync.store-bridge';
import {
  isPlaybackStateSyncAck,
  isVersionConflict,
  parseSyncAckError,
} from './playback-sync.utils';

export function scheduleFlushWriteQueue() {
  if (getFlushMicrotaskScheduled()) return;
  setFlushMicrotaskScheduled(true);
  queueMicrotask(() => {
    setFlushMicrotaskScheduled(false);
    flushWriteQueue();
  });
}

/**
 * Queue a full snapshot (latest store wins). Clears a pending playing-only write.
 * @param schedule - when false, caller will call `flushWriteQueue()` immediately (e.g. after conflict hydrate).
 */
export function mergeOrQueueFullSnapshot(claimActiveDevice: boolean, schedule = true) {
  const s = usePlayerStore.getState();
  if (!s.currentTrack) return;

  setPendingPlayingWrite(null);
  const pending = getPendingSetStateWrite();
  const nextClaim = pending?.claimActiveDevice || claimActiveDevice;
  setPendingSetStateWrite({ kind: 'full-state', claimActiveDevice: nextClaim });
  if (schedule) {
    scheduleFlushWriteQueue();
  }
}

let writeGeneration = 0;

export function clearPlaybackWrites() {
  writeGeneration++;
  setWriteInFlight(false);
  setPendingSetStateWrite(null);
  setPendingPlayingWrite(null);
}

function handleSyncWriteAck(
  result: PlaybackState | { error?: string; code?: string } | undefined,
  sentTrackId: string,
  claim: boolean,
) {
  const err = parseSyncAckError(result);
  if (err && isVersionConflict(err.message, err.code)) {
    const socket = getSocket();
    const generation = writeGeneration;
    socket?.emit('query:get-state', {}, (state: PlaybackState | null) => {
      if (getSocket() !== socket || generation !== writeGeneration) return;
      const local = usePlayerStore.getState();
      if (state && state.version >= local.playbackVersion) {
        const remoteOwnsPlayback =
          state.activeDeviceId && state.activeDeviceId !== local.localPlaybackDeviceId;
        if (remoteOwnsPlayback) {
          clearPlaybackWrites();
          applyStateFromServer(state);
        } else if (
          local.currentTrack &&
          (state.activeDeviceId === local.localPlaybackDeviceId ||
            (getPendingSetStateWrite() && local.currentTrack.id !== sentTrackId))
        ) {
          // A time update from this device can win the version race with a transport command.
          usePlayerStore.setState({ playbackVersion: state.version });
          mergeOrQueueFullSnapshot(claim, false);
        } else {
          applyStateFromServer(state);
        }
      }
      setWriteInFlight(false);
      flushWriteQueue();
    });
    return;
  }

  setWriteInFlight(false);
  if (err) console.warn('[playback-sync] the server refused a write', err.message);
  if (isPlaybackStateSyncAck(result)) {
    const local = usePlayerStore.getState();
    if (getPendingSetStateWrite() && result.version >= local.playbackVersion) {
      // The ack supplies the version for the next write. The pending snapshot owns the UI.
      usePlayerStore.setState({ playbackVersion: result.version });
    } else {
      applyStateFromServer(result);
    }
  }
  flushWriteQueue();
}

/**
 * Send the next queued mutation. Full `set-state` takes precedence over `set-playing-state`.
 */
export function flushWriteQueue() {
  if (!isPlaybackSocketConnected() || getWriteInFlight()) return;

  const socket = getSocket()!;
  const generation = writeGeneration;
  const pendingFull = getPendingSetStateWrite();
  if (pendingFull) {
    const job = pendingFull;
    setPendingSetStateWrite(null);

    const s = usePlayerStore.getState();
    if (!s.currentTrack) {
      // Safe recursion: pendingFull was cleared, so we only process remaining queued writes.
      flushWriteQueue();
      return;
    }

    setWriteInFlight(true);
    const state = buildSetStateBody(s.currentTrack);
    const sentTrackId = s.currentTrack.id;

    socket.emit(
      'command:set-state',
      {
        state,
        expectedVersion: s.playbackVersion,
        claimActiveDevice: job.claimActiveDevice,
      } satisfies SetPlaybackStateRequest,
      (ack: PlaybackState | { error?: string; code?: string }) => {
        if (getSocket() !== socket || generation !== writeGeneration) return;
        handleSyncWriteAck(ack, sentTrackId, job.claimActiveDevice);
      },
    );
    return;
  }

  const pendingPlaying = getPendingPlayingWrite();
  if (pendingPlaying) {
    const job = pendingPlaying;
    setPendingPlayingWrite(null);

    const s = usePlayerStore.getState();
    if (!s.currentTrack || s.playbackVersion === 0) {
      mergeOrQueueFullSnapshot(job.claimActiveDevice, false);
      flushWriteQueue();
      return;
    }

    setWriteInFlight(true);
    const sentTrackId = s.currentTrack.id;
    const payload: SetPlayingStateRequest = {
      isPlaying: s.isPlaying,
      expectedVersion: s.playbackVersion,
    };

    socket.emit(
      'command:set-playing-state',
      payload,
      (ack: PlaybackState | { error?: string; code?: string }) => {
        if (getSocket() !== socket || generation !== writeGeneration) return;
        handleSyncWriteAck(ack, sentTrackId, job.claimActiveDevice);
      },
    );
  }
}

export function requestSetStateWrite(claimActiveDevice: boolean) {
  if (!isPlaybackSocketConnected()) return;

  const { currentTrack } = usePlayerStore.getState();
  if (!currentTrack) return;

  mergeOrQueueFullSnapshot(claimActiveDevice);
}
