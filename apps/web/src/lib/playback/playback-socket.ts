import type { PlaybackDevice } from '@repo/contracts';
import { io } from 'socket.io-client';

const getApiBaseUrl = () => import.meta.env.VITE_API_URL || 'http://localhost:8000';

type CreatePlaybackSocketOptions = {
  /** Read on every handshake: the token in use when the socket was made expires. */
  getAccessToken: () => string | null;
  playbackDeviceId: string;
  deviceName: string;
  deviceIcon: PlaybackDevice['icon'];
};

export function createPlaybackSocket({
  getAccessToken,
  playbackDeviceId,
  deviceName,
  deviceIcon,
}: CreatePlaybackSocketOptions) {
  const apiBaseUrl = new URL('/playback', getApiBaseUrl()).toString();

  const socket = io(apiBaseUrl, {
    auth: (send) =>
      send({
        token: getAccessToken(),
        playbackDeviceId,
        deviceName,
        deviceIcon,
      }),
    withCredentials: true,
  });

  return socket;
}
