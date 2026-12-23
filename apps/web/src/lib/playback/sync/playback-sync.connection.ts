import { getLocalPlaybackDeviceMetadata } from '@/lib/playback/playback-device';
import { createPlaybackSocket } from '@/lib/playback/playback-socket';
import { usePlayerStore } from '@/stores/player-store/player.store';
import type { PlaybackState } from '@repo/contracts';
import type { Socket } from 'socket.io-client';
import { emitPresenceTouch, listPlaybackDevices } from './playback-sync.commands';
import { firePlaybackCommand } from './playback-sync.fire-and-forget';
import {
  getSocket,
  isPlaybackSocketConnected,
  resetPlaybackSyncModuleState,
  setSocket,
} from './playback-sync.state';
import { applyCurrentTimeServerUpdate, applyStateFromServer } from './playback-sync.store-bridge';
import { clearPlaybackWrites } from './playback-sync.write-pipeline';

/** Must stay below the API `playback_devices` Redis key TTL (90s). */
export const PLAYBACK_PRESENCE_TOUCH_INTERVAL_MS = 45_000;

let presenceTouchInterval: ReturnType<typeof setInterval> | null = null;

function clearPresenceTouchInterval() {
  if (presenceTouchInterval !== null) {
    clearInterval(presenceTouchInterval);
    presenceTouchInterval = null;
  }
}

export function getPlaybackSocket(): Socket | null {
  return getSocket();
}

export function isPlaybackSyncConnected(): boolean {
  return isPlaybackSocketConnected();
}

function hydrate(sock: Socket, stillConnected: () => boolean) {
  if (!sock.connected) return;

  const start = usePlayerStore.getState();
  sock.emit('query:get-state', {}, (payload: PlaybackState | null) => {
    if (getSocket() !== sock || !stillConnected()) return;
    const local = usePlayerStore.getState();
    if (
      local.currentTrack?.id !== start.currentTrack?.id ||
      local.playbackVersion !== start.playbackVersion
    )
      return;

    if (payload) {
      // Reconnecting can cross a server session reset, where versions start over.
      if (payload.version < local.playbackVersion) {
        usePlayerStore.setState({ playbackVersion: 0 });
      }
      local.applyPlaybackStateFromServer(payload);
    } else {
      local.clearSessionPlayback();
    }
  });
}

export function connectPlaybackSync(accessToken: string) {
  disconnectPlaybackSync();
  const localDevice = getLocalPlaybackDeviceMetadata();
  usePlayerStore.getState().setLocalPlaybackDeviceId(localDevice.playbackDeviceId);

  setSocket(
    createPlaybackSocket({
      accessToken,
      playbackDeviceId: localDevice.playbackDeviceId,
      deviceName: localDevice.deviceName,
      deviceIcon: localDevice.deviceIcon,
    }),
  );

  const sock = getSocket()!;

  let connection = 0;
  sock.on('connect', () => {
    const generation = ++connection;
    hydrate(sock, () => generation === connection);
    firePlaybackCommand(listPlaybackDevices(), 'listPlaybackDevices');
    void emitPresenceTouch().catch(() => {
      /* presence is best-effort; next interval will retry */
    });
    clearPresenceTouchInterval();
    presenceTouchInterval = setInterval(() => {
      void emitPresenceTouch().catch(() => {
        /* best-effort */
      });
    }, PLAYBACK_PRESENCE_TOUCH_INTERVAL_MS);
  });

  sock.on('disconnect', () => {
    connection++;
    clearPlaybackWrites();
    clearPresenceTouchInterval();
  });

  sock.on('event:playback-state-updated', (state: PlaybackState) => {
    applyStateFromServer(state);
  });

  sock.on('event:playback-session-ended', () => {
    usePlayerStore.getState().clearSessionPlayback();
  });

  sock.on('event:current-time-updated', (payload: { currentTime: number; version: number }) => {
    applyCurrentTimeServerUpdate(payload);
  });

  sock.on('connect_error', (err: Error) => {
    console.error('[playback] connect_error', err.message);
  });

  sock.on('exception', (err: unknown) => {
    console.error('[playback] exception', err);
  });
}

export function disconnectPlaybackSync() {
  clearPresenceTouchInterval();
  const sock = getSocket();
  if (!sock) return;
  resetPlaybackSyncModuleState();
  sock.disconnect();
  sock.removeAllListeners();
}
