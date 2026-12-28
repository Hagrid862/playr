import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createPlaybackSocket } from './playback-socket';
import { io } from 'socket.io-client';

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => ({ connected: true })),
}));

describe('playback-socket', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_API_URL', 'http://api.test');
  });

  it('creates socket with correct url and options', () => {
    const options = {
      getAccessToken: () => 'token',
      playbackDeviceId: 'device-id',
      deviceName: 'Device',
      deviceIcon: 'desktop' as const,
    };

    createPlaybackSocket(options);

    expect(io).toHaveBeenCalledWith('http://api.test/playback', {
      auth: expect.any(Function),
      withCredentials: true,
    });
  });

  it('reads the access token again on every handshake', () => {
    const getAccessToken = vi.fn().mockReturnValueOnce('first').mockReturnValueOnce('rotated');
    createPlaybackSocket({
      getAccessToken,
      playbackDeviceId: 'device-id',
      deviceName: 'Device',
      deviceIcon: 'desktop',
    });
    const { auth } = vi.mocked(io).mock.calls[0]![1] as {
      auth: (send: (data: object) => void) => void;
    };
    const send = vi.fn();

    auth(send);
    auth(send);

    expect(send.mock.calls.map(([data]) => data)).toEqual([
      {
        token: 'first',
        playbackDeviceId: 'device-id',
        deviceName: 'Device',
        deviceIcon: 'desktop',
      },
      {
        token: 'rotated',
        playbackDeviceId: 'device-id',
        deviceName: 'Device',
        deviceIcon: 'desktop',
      },
    ]);
  });

  it('handles trailing slash in api url', () => {
    vi.stubEnv('VITE_API_URL', 'http://api.test/');

    createPlaybackSocket({
      getAccessToken: () => 'token',
      playbackDeviceId: 'id',
      deviceName: 'device',
      deviceIcon: 'desktop',
    });

    expect(io).toHaveBeenCalledWith('http://api.test/playback', expect.anything());
  });

  it('uses default fallback if VITE_API_URL is missing', () => {
    vi.stubEnv('VITE_API_URL', '');

    createPlaybackSocket({
      getAccessToken: () => 'token',
      playbackDeviceId: 'id',
      deviceName: 'device',
      deviceIcon: 'desktop',
    });

    expect(io).toHaveBeenCalledWith('http://localhost:8000/playback', expect.anything());
  });
});
