import { createPlayerStateMock } from '@/components/app/test-utils/player-test-utils';
import { restoreSessionFromCookie, useAuthStore } from '@/stores/auth.store';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlaybackSocket } from '../playback-socket';
import {
  connectPlaybackSync,
  disconnectPlaybackSync,
  getPlaybackSocket,
  isPlaybackSyncConnected,
  PLAYBACK_PRESENCE_TOUCH_INTERVAL_MS,
} from './playback-sync';
import { emitPresenceTouch } from './playback-sync.commands';
import {
  asSocketMock,
  basePlaybackSyncTestState,
  createPlaybackSocketMock,
  findEmitAck,
  findOnHandler,
  flushMicrotasks,
  playbackStateFixture,
  type EmitCallbackPayload,
  type PlaybackSocketMock,
} from './playback-sync.test-helpers';

vi.mock('../playback-socket', () => ({
  createPlaybackSocket: vi.fn(() => ({
    on: vi.fn(),
    emit: vi.fn(),
    once: vi.fn(),
    off: vi.fn(),
    disconnect: vi.fn(),
    removeAllListeners: vi.fn(),
    connected: true,
  })),
}));

vi.mock('@/stores/auth.store', () => ({
  useAuthStore: { getState: vi.fn(() => ({ accessToken: 'token' })) },
  restoreSessionFromCookie: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../playback-device', () => ({
  getLocalPlaybackDeviceMetadata: vi.fn(() => ({
    playbackDeviceId: 'device-1',
    deviceName: 'Web',
    deviceIcon: 'desktop',
  })),
}));

vi.mock('@/stores/player-store/player.store', () => ({
  usePlayerStore: {
    getState: vi.fn(),
    setState: vi.fn(),
  },
}));

vi.mock('./playback-sync.commands', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./playback-sync.commands')>();
  return {
    ...actual,
    emitPresenceTouch: vi.fn().mockResolvedValue(undefined),
  };
});

describe('playback-sync connection', () => {
  let mockSocket: PlaybackSocketMock;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSocket = createPlaybackSocketMock();
    vi.mocked(createPlaybackSocket).mockReturnValue(asSocketMock(mockSocket));
    vi.mocked(usePlayerStore.getState).mockReturnValue({ ...basePlaybackSyncTestState });
  });

  afterEach(() => {
    disconnectPlaybackSync();
  });

  describe('connectPlaybackSync', () => {
    it('initializes socket and registers listeners', () => {
      connectPlaybackSync();

      expect(createPlaybackSocket).toHaveBeenCalled();
      expect(mockSocket.on).toHaveBeenCalledWith('connect', expect.any(Function));
      expect(mockSocket.on).toHaveBeenCalledWith('disconnect', expect.any(Function));
      expect(mockSocket.on).toHaveBeenCalledWith(
        'event:playback-state-updated',
        expect.any(Function),
      );
      expect(mockSocket.on).toHaveBeenCalledWith(
        'event:current-time-updated',
        expect.any(Function),
      );
      expect(mockSocket.on).toHaveBeenCalledWith(
        'event:playback-session-ended',
        expect.any(Function),
      );
      expect(mockSocket.on).toHaveBeenCalledWith('connect_error', expect.any(Function));
      expect(mockSocket.on).toHaveBeenCalledWith('exception', expect.any(Function));
    });

    it('hydrates state on connect', () => {
      connectPlaybackSync();
      const connectHandler = findOnHandler(mockSocket.on.mock.calls, 'connect');

      connectHandler();

      expect(mockSocket.emit).toHaveBeenCalledWith('query:get-state', {}, expect.any(Function));
      const hydrateAck = findEmitAck(mockSocket.emit.mock.calls, 'query:get-state');
      hydrateAck(playbackStateFixture({ version: 1 }));
      expect(usePlayerStore.getState().applyPlaybackStateFromServer).toHaveBeenCalled();

      expect(mockSocket.emit).toHaveBeenCalledWith('query:list-devices', {}, expect.any(Function));
    });

    it('accepts a reset server version on reconnect and discards the old hydrate response', () => {
      const local = createPlayerStateMock({ ...basePlaybackSyncTestState, playbackVersion: 25 });
      vi.mocked(usePlayerStore.getState).mockReturnValue(local);
      connectPlaybackSync();
      const connectHandler = findOnHandler(mockSocket.on.mock.calls, 'connect');
      const disconnectHandler = findOnHandler(mockSocket.on.mock.calls, 'disconnect');

      connectHandler();
      const oldAck = findEmitAck(mockSocket.emit.mock.calls, 'query:get-state');
      disconnectHandler();
      mockSocket.emit.mockClear();
      connectHandler();
      const reconnectAck = findEmitAck(mockSocket.emit.mock.calls, 'query:get-state');

      const newSession = playbackStateFixture({ version: 1 });
      reconnectAck(newSession);
      oldAck(playbackStateFixture({ version: 26 }));
      expect(usePlayerStore.setState).toHaveBeenCalledWith({ playbackVersion: 0 });
      expect(local.applyPlaybackStateFromServer).toHaveBeenCalledExactlyOnceWith(newSession);
    });

    it('swallows rejected presence-touch on initial connect', async () => {
      mockSocket.emit.mockImplementation(
        (event: string, _data: unknown, cb?: (r: unknown) => void) => {
          if (event === 'query:get-state' && cb) cb(null);
          if (event === 'query:list-devices' && cb) cb({ devices: [] });
        },
      );
      const emitPresenceTouchMock = vi.mocked(emitPresenceTouch);
      emitPresenceTouchMock.mockRejectedValueOnce(new Error('presence failed on connect'));
      emitPresenceTouchMock.mockResolvedValue(undefined);

      connectPlaybackSync();
      const connectHandler = findOnHandler(mockSocket.on.mock.calls, 'connect');
      connectHandler();
      await flushMicrotasks();

      expect(emitPresenceTouchMock).toHaveBeenCalledTimes(1);

      emitPresenceTouchMock.mockReset();
      emitPresenceTouchMock.mockResolvedValue(undefined);
    });

    it('swallows rejected presence-touch from the heartbeat interval', async () => {
      vi.useFakeTimers();
      try {
        mockSocket.emit.mockImplementation(
          (event: string, _data: unknown, cb?: (r: unknown) => void) => {
            if (event === 'query:get-state' && cb) cb(null);
            if (event === 'query:list-devices' && cb) cb({ devices: [] });
          },
        );
        const emitPresenceTouchMock = vi.mocked(emitPresenceTouch);
        emitPresenceTouchMock.mockResolvedValueOnce(undefined);
        emitPresenceTouchMock.mockRejectedValue(new Error('presence failed'));

        connectPlaybackSync();
        const connectHandler = findOnHandler(mockSocket.on.mock.calls, 'connect');
        connectHandler();

        await vi.advanceTimersByTimeAsync(PLAYBACK_PRESENCE_TOUCH_INTERVAL_MS);
        await flushMicrotasks();

        expect(emitPresenceTouchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
      } finally {
        vi.useRealTimers();
        vi.mocked(emitPresenceTouch).mockReset();
        vi.mocked(emitPresenceTouch).mockResolvedValue(undefined);
      }
    });

    it('clears presence heartbeat interval on socket disconnect', async () => {
      vi.useFakeTimers();
      try {
        mockSocket.emit.mockImplementation(
          (event: string, _data: unknown, cb?: (r: unknown) => void) => {
            if (event === 'query:get-state' && cb) cb(null);
            if (event === 'query:list-devices' && cb) cb({ devices: [] });
          },
        );
        const emitPresenceTouchMock = vi.mocked(emitPresenceTouch);
        emitPresenceTouchMock.mockResolvedValue(undefined);

        connectPlaybackSync();
        const connectHandler = findOnHandler(mockSocket.on.mock.calls, 'connect');
        const disconnectHandler = findOnHandler(mockSocket.on.mock.calls, 'disconnect');
        connectHandler();
        await flushMicrotasks();
        disconnectHandler();
        await vi.advanceTimersByTimeAsync(PLAYBACK_PRESENCE_TOUCH_INTERVAL_MS);
        await flushMicrotasks();

        expect(emitPresenceTouchMock).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
        vi.mocked(emitPresenceTouch).mockReset();
        vi.mocked(emitPresenceTouch).mockResolvedValue(undefined);
      }
    });

    it('recovers when first listPlaybackDevices call fails on connect', async () => {
      connectPlaybackSync();
      const connectHandler = findOnHandler(mockSocket.on.mock.calls, 'connect');
      let listDevicesEmits = 0;
      mockSocket.emit.mockImplementation((event, _data, cb) => {
        if (event === 'query:get-state' && cb) cb(null);
        if (event === 'query:list-devices') {
          listDevicesEmits += 1;
          if (listDevicesEmits === 1) {
            queueMicrotask(() => mockSocket.simulateDisconnect());
          } else if (cb) {
            cb({ devices: [] });
          }
        }
      });
      connectHandler(); // first connect -> list-devices fails
      await flushMicrotasks();
      connectHandler(); // reconnect -> list-devices succeeds
      await flushMicrotasks();
      expect(listDevicesEmits).toBe(2);
      expect(usePlayerStore.getState().setPlaybackDevices).toHaveBeenCalledWith([]);
    });

    it('applies state from server on update event', () => {
      connectPlaybackSync();
      const updateHandler = findOnHandler(mockSocket.on.mock.calls, 'event:playback-state-updated');

      const newState = playbackStateFixture({ version: 2 });
      updateHandler(newState);

      expect(usePlayerStore.getState().applyPlaybackStateFromServer).toHaveBeenCalledWith(newState);
    });

    it('clears session when playback-session-ended fires', () => {
      connectPlaybackSync();
      const endedHandler = findOnHandler(mockSocket.on.mock.calls, 'event:playback-session-ended');
      endedHandler();
      expect(usePlayerStore.getState().clearSessionPlayback).toHaveBeenCalled();
    });

    it('applies current time update from server', () => {
      connectPlaybackSync();
      const timeHandler = findOnHandler(mockSocket.on.mock.calls, 'event:current-time-updated');

      vi.mocked(usePlayerStore.getState).mockReturnValue(
        createPlayerStateMock({
          ...basePlaybackSyncTestState,
          playbackVersion: 1,
          activeDeviceId: 'other-device',
          localPlaybackDeviceId: 'this-device',
        }),
      );

      timeHandler({ currentTime: 20, version: 2 });
      expect(usePlayerStore.setState).toHaveBeenCalledWith({
        playbackVersion: 2,
        currentTime: 20,
      });

      vi.mocked(usePlayerStore.getState).mockReturnValue(
        createPlayerStateMock({
          ...basePlaybackSyncTestState,
          playbackVersion: 5,
          activeDeviceId: 'other-device',
          localPlaybackDeviceId: 'this-device',
        }),
      );
      timeHandler({ currentTime: 20, version: 2 });
      expect(usePlayerStore.setState).toHaveBeenCalledTimes(1);

      vi.mocked(usePlayerStore.getState).mockReturnValue(
        createPlayerStateMock({
          ...basePlaybackSyncTestState,
          playbackVersion: 1,
          activeDeviceId: 'this-device',
          localPlaybackDeviceId: 'this-device',
        }),
      );

      timeHandler({ currentTime: 20, version: 2 });
      expect(usePlayerStore.setState).toHaveBeenCalledWith({
        playbackVersion: 2,
      });
    });

    it('handles connect errors and exceptions', () => {
      connectPlaybackSync();
      const errorHandler = findOnHandler(mockSocket.on.mock.calls, 'connect_error');
      const exceptionHandler = findOnHandler(mockSocket.on.mock.calls, 'exception');

      const spyConsole = vi.spyOn(console, 'error').mockImplementation(() => {});
      errorHandler({ message: 'fail' });
      exceptionHandler('big fail');
      expect(spyConsole).toHaveBeenCalledTimes(2);
      spyConsole.mockRestore();
    });
  });

  describe('isPlaybackSyncConnected', () => {
    it('returns socket status', () => {
      expect(isPlaybackSyncConnected()).toBe(false);
      connectPlaybackSync();
      expect(isPlaybackSyncConnected()).toBe(true);
    });
  });

  describe('getPlaybackSocket', () => {
    it('returns the socket', () => {
      connectPlaybackSync();
      expect(getPlaybackSocket()).toBe(mockSocket);
    });
  });

  describe('hydrate edge cases', () => {
    it('handles null payload', () => {
      connectPlaybackSync();
      const connectHandler = findOnHandler(mockSocket.on.mock.calls, 'connect');
      mockSocket.emit.mockImplementation(
        (event: string, _data: unknown, callback: (r: EmitCallbackPayload) => void) => {
          if (event === 'query:get-state') callback(null);
        },
      );
      connectHandler();
      expect(usePlayerStore.getState().applyPlaybackStateFromServer).not.toHaveBeenCalled();
      expect(usePlayerStore.getState().clearSessionPlayback).toHaveBeenCalled();
    });

    it('returns early if disconnected', () => {
      connectPlaybackSync();
      mockSocket.connected = false;
      const connectHandler = findOnHandler(mockSocket.on.mock.calls, 'connect');
      connectHandler();
      expect(mockSocket.emit).not.toHaveBeenCalledWith(
        'query:get-state',
        expect.any(Object),
        expect.any(Function),
      );
    });
  });

  describe('a connection the server refused or closed', () => {
    let accessToken: string | null;
    let connectError: (...args: unknown[]) => void;

    beforeEach(() => {
      vi.useFakeTimers();
      vi.spyOn(console, 'error').mockImplementation(() => {});
      accessToken = 'expired';
      vi.mocked(useAuthStore.getState).mockImplementation(
        () => ({ accessToken }) as ReturnType<typeof useAuthStore.getState>,
      );
      connectPlaybackSync();
      // What the socket does before each handshake.
      vi.mocked(createPlaybackSocket).mock.calls[0]![0].getAccessToken();
      connectError = findOnHandler(mockSocket.on.mock.calls, 'connect_error');
      mockSocket.active = false;
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.mocked(console.error).mockRestore();
    });

    it('fetches a new access token and reconnects', async () => {
      connectError({ message: 'Invalid token' });
      await vi.advanceTimersByTimeAsync(1000);

      expect(restoreSessionFromCookie).toHaveBeenCalledOnce();
      expect(mockSocket.connect).toHaveBeenCalledOnce();
    });

    it('reconnects after the server closed the connection', async () => {
      findOnHandler(mockSocket.on.mock.calls, 'disconnect')('io server disconnect');
      await vi.advanceTimersByTimeAsync(1000);

      expect(mockSocket.connect).toHaveBeenCalledOnce();
    });

    it('does not rotate a token that was already replaced', async () => {
      accessToken = 'rotated';

      connectError({ message: 'Invalid token' });
      await vi.advanceTimersByTimeAsync(1000);

      expect(restoreSessionFromCookie).not.toHaveBeenCalled();
      expect(mockSocket.connect).toHaveBeenCalledOnce();
    });

    it('waits longer after each refusal', async () => {
      connectError({ message: 'Internal server error' });
      await vi.advanceTimersByTimeAsync(1000);
      connectError({ message: 'Internal server error' });
      await vi.advanceTimersByTimeAsync(1999);

      expect(mockSocket.connect).toHaveBeenCalledOnce();

      await vi.advanceTimersByTimeAsync(1);

      expect(mockSocket.connect).toHaveBeenCalledTimes(2);
    });

    it('leaves a dropped connection to Socket.IO', async () => {
      mockSocket.active = true;

      connectError({ message: 'xhr poll error' });
      findOnHandler(mockSocket.on.mock.calls, 'disconnect')('transport close');
      await vi.advanceTimersByTimeAsync(30_000);

      expect(mockSocket.connect).not.toHaveBeenCalled();
    });

    it('gives up once playback sync is turned off', async () => {
      connectError({ message: 'Invalid token' });

      disconnectPlaybackSync();
      await vi.advanceTimersByTimeAsync(30_000);

      expect(restoreSessionFromCookie).not.toHaveBeenCalled();
      expect(mockSocket.connect).not.toHaveBeenCalled();
    });
  });

  it('ignores a hydrate the server refused', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    connectPlaybackSync();
    findOnHandler(mockSocket.on.mock.calls, 'connect')();

    findEmitAck(
      mockSocket.emit.mock.calls,
      'query:get-state',
    )({
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR',
    });

    expect(usePlayerStore.getState().applyPlaybackStateFromServer).not.toHaveBeenCalled();
    expect(usePlayerStore.getState().clearSessionPlayback).not.toHaveBeenCalled();
    vi.mocked(console.warn).mockRestore();
  });
});
