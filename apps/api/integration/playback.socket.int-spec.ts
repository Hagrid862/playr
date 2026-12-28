import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { PlaybackState, SetPlaybackStateRequest } from '@repo/contracts';
import { sessionBuilder } from '@repo/testing/builders';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { PrismaServiceMock } from '../src/testing/prisma-service.mock';
import type { FakePlaybackRedis } from './fake-playback-redis';
import { setupJwtAuthPrismaMocks } from './jwt-auth-prisma-setup';
import { createIntegrationApp } from './test-utils';

const USER_ID = 'user-playback-socket';
const SESSION_ID = 'session-playback-socket';

const state: SetPlaybackStateRequest['state'] = {
  devices: [{ id: 'device-a', name: 'Web Player', icon: 'desktop' }],
  isPlaying: false,
  trackData: {
    id: 'track-1',
    trackId: 'track-1',
    title: 'Track 1',
    artists: ['Artist 1'],
    albumName: 'Album 1',
    albumId: 'album-1',
    albumArt: 'art.png',
    duration: 180,
    explicit: false,
  },
  queue: [],
  history: [],
  currentTime: 0,
  volume: 1,
  repeatMode: 'off',
  shuffle: false,
  favorited: 'not-set',
  inLibrary: false,
};

/** A real client against the real gateway, so guards, the exception filter and acks all run. */
describe('Playback socket (Integration)', () => {
  let app: INestApplication;
  let prismaMock: PrismaServiceMock;
  let fakeRedis: FakePlaybackRedis;
  const sockets: Socket[] = [];

  const accessToken = (expiresInSeconds: number) =>
    new JwtService().signAsync(
      { sub: USER_ID, username: 'playback-socket', sessionId: SESSION_ID },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: expiresInSeconds },
    );

  const connect = async (token: string) => {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const socket = io(`http://127.0.0.1:${port}/playback`, {
      auth: { token, playbackDeviceId: 'device-a' },
      transports: ['websocket'],
      reconnection: false,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    return socket;
  };

  const send = <T = PlaybackState>(socket: Socket, event: string, body: object = {}) =>
    socket.timeout(2000).emitWithAck(event, body) as Promise<T>;

  /** Past the `exp` of a token signed for one second. */
  const outliveOneSecondToken = () => new Promise((resolve) => setTimeout(resolve, 2100));

  beforeAll(async () => {
    const setup = await createIntegrationApp();
    app = setup.app;
    prismaMock = setup.prismaMock;
    fakeRedis = setup.playbackRedis;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    fakeRedis.reset();
    setupJwtAuthPrismaMocks(prismaMock, { userId: USER_ID, sessionId: SESSION_ID });
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses to connect with an expired access token', async () => {
    const token = await accessToken(1);
    await outliveOneSecondToken();

    await expect(connect(token)).rejects.toThrow('Invalid token');
  });

  it('keeps serving an open connection after its access token expired', async () => {
    const socket = await connect(await accessToken(1));
    await outliveOneSecondToken();

    const created = await send(socket, 'command:set-state', { state, expectedVersion: 0 });

    expect(created.version).toBe(1);
  });

  it('stops serving a connection once its session is revoked', async () => {
    const socket = await connect(await accessToken(60));
    prismaMock.client.session.findUnique.mockResolvedValue(
      sessionBuilder({ id: SESSION_ID, userId: USER_ID, revokedAt: new Date(), deletedAt: null }),
    );

    await expect(send(socket, 'command:presence-touch')).resolves.toEqual({
      error: 'Unauthorized: Invalid token',
      code: 'UNAUTHORIZED',
    });
  });

  it('answers a version conflict through the acknowledgement', async () => {
    const socket = await connect(await accessToken(60));
    const exceptions = vi.fn();
    socket.on('exception', exceptions);
    await send(socket, 'command:set-state', { state, expectedVersion: 0 });

    await expect(
      send(socket, 'command:set-playing-state', { isPlaying: true, expectedVersion: 9 }),
    ).resolves.toEqual({ error: 'Expected version mismatch.', code: 'CONFLICT' });
    expect(exceptions).not.toHaveBeenCalled();
  });

  it('emits an exception event when the client asked for no acknowledgement', async () => {
    const socket = await connect(await accessToken(60));
    const exception = new Promise((resolve) => socket.once('exception', resolve));

    socket.emit('command:set-playing-state', { isPlaying: true, expectedVersion: 1 });

    await expect(exception).resolves.toMatchObject({ statusCode: 404 });
  });
});
