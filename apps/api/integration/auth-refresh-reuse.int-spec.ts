import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RefreshToken, Session } from '@repo/db';
import { refreshTokenBuilder, sessionBuilder, userBuilder } from '@repo/testing/builders';
import { PrismaServiceMock } from '../src/testing/prisma-service.mock';
import request from 'supertest';
import { vi } from 'vitest';
import { AuthTokens, TokenService } from '../src/features/auth/services/token.service';
import { PlaybackGateway } from '../src/features/playback/playback.gateway';
import { RefreshTokenRepository } from '../src/shared/repositories/refresh-token.repository';
import { SessionRepository } from '../src/shared/repositories/session.repository';
import { createIntegrationApp } from './test-utils';

// The tests send more refreshes than the rate limit allows. Env is read when AppModule is imported.
vi.hoisted(() => {
  process.env.THROTTLE_ENABLED = 'false';
});

const START = new Date('2026-01-01T12:00:00.000Z');
const user = userBuilder({ id: 'user-123', username: 'testuser' });

/** Back the Prisma mock with rows, so that consecutive requests see each other's writes. */
function useInMemoryAuthTables(prisma: PrismaServiceMock) {
  const sessions = new Map<string, Session>();
  const tokens = new Map<string, RefreshToken>();
  const client = prisma.client;

  type Where = {
    token?: string;
    sessionId?: string;
    session?: { userId: string };
    revokedAt?: null;
  };
  const matches = (row: RefreshToken, where: Where) =>
    (where.token === undefined || row.token === where.token) &&
    (where.sessionId === undefined || row.sessionId === where.sessionId) &&
    (where.session === undefined || sessions.get(row.sessionId)?.userId === where.session.userId) &&
    (where.revokedAt === undefined || row.revokedAt === null);

  client.user.findUnique.mockImplementation((() => Promise.resolve(user)) as never);
  client.session.create.mockImplementation((({ data }: { data: { expiresAt: Date } }) => {
    const session = sessionBuilder({
      id: `session-${sessions.size + 1}`,
      userId: user.id,
      expiresAt: data.expiresAt,
      revokedAt: null,
      deletedAt: null,
    });
    sessions.set(session.id, session);
    return Promise.resolve(session);
  }) as never);
  client.session.findUnique.mockImplementation((({ where }: { where: { id: string } }) =>
    Promise.resolve(sessions.get(where.id) ?? null)) as never);
  client.session.update.mockImplementation((({
    where,
    data,
  }: {
    where: { id: string };
    data: Partial<Session>;
  }) => Promise.resolve(Object.assign(sessions.get(where.id)!, data))) as never);
  client.session.updateMany.mockImplementation((({ data }: { data: Partial<Session> }) => {
    sessions.forEach((session) => Object.assign(session, data));
    return Promise.resolve({ count: sessions.size });
  }) as never);

  client.refreshToken.findUnique.mockImplementation((({ where }: { where: { token: string } }) => {
    const row = tokens.get(where.token);
    return Promise.resolve(row ? { ...row } : null);
  }) as never);
  client.refreshToken.create.mockImplementation((({
    data,
  }: {
    data: { token: string; session: { connect: { id: string } } };
  }) => {
    if (tokens.has(data.token)) throw new Error('Unique constraint failed on token');
    const row = refreshTokenBuilder({ token: data.token, sessionId: data.session.connect.id });
    tokens.set(row.token, row);
    return Promise.resolve(row);
  }) as never);
  client.refreshToken.updateMany.mockImplementation((({
    where,
    data,
  }: {
    where: Where;
    data: Partial<RefreshToken>;
  }) => {
    const rows = [...tokens.values()].filter((row) => matches(row, where));
    rows.forEach((row) => Object.assign(row, data));
    return Promise.resolve({ count: rows.length });
  }) as never);

  return {
    sessions,
    tokens,
    reset: () => {
      sessions.clear();
      tokens.clear();
    },
  };
}

describe('POST /auth/refresh reuse grace window', () => {
  let app: INestApplication;
  let tokenService: TokenService;
  let db: ReturnType<typeof useInMemoryAuthTables>;
  let prismaMock: PrismaServiceMock;

  beforeAll(async () => {
    const setup = await createIntegrationApp();
    app = setup.app;
    prismaMock = setup.prismaMock;
    tokenService = app.get(TokenService);
  });

  beforeEach(() => {
    db = useInMemoryAuthTables(prismaMock);
    db.reset();
    // Only Date is faked: the HTTP server keeps its real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(START);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  const login = () => tokenService.generateAuthTokens(user.id, user.username);
  const advance = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);
  const refresh = (token: string) =>
    request(app.getHttpServer()).post('/auth/refresh').set('Cookie', `refreshToken=${token}`);
  const cookieToken = (response: request.Response) =>
    /refreshToken=([^;]+)/.exec(String(response.get('Set-Cookie')))?.[1] ?? '';
  const rotate = async (token: string) => cookieToken(await refresh(token).expect(200));
  const activeTokens = () => [...db.tokens.values()].filter((row) => !row.revokedAt);
  const revokedSessions = () => [...db.sessions.values()].filter((row) => row.revokedAt);

  it('returns the same successor to a repeated request, without a second chain', async () => {
    const { refreshToken } = await login();
    const successor = await rotate(refreshToken);
    const { expiresAt } = db.sessions.get('session-1')!;

    advance(10);
    const repeated = await refresh(refreshToken).expect(200);

    expect(cookieToken(repeated)).toBe(successor);
    expect(repeated.body.data.accessToken).toBeDefined();
    expect(db.tokens.size).toBe(2);
    expect(activeTokens()).toHaveLength(1);
    expect(db.tokens.has(successor)).toBe(false); // only the digest is stored
    expect(db.sessions.get('session-1')!.expiresAt).toEqual(expiresAt);
    expect(revokedSessions()).toHaveLength(0);
    await rotate(successor);
  });

  it('gives both of two racing requests one successor', async () => {
    const { refreshToken } = await login();
    // Hold both requests until each has seen the token as still active.
    const realVerify = tokenService.verifyRefreshToken.bind(tokenService);
    const barrier = Promise.withResolvers<void>();
    let waiting = 0;
    vi.spyOn(tokenService, 'verifyRefreshToken').mockImplementation(async (token) => {
      const decoded = await realVerify(token);
      if (++waiting === 2) barrier.resolve();
      await barrier.promise;
      return decoded;
    });

    const [first, second] = await Promise.all([refresh(refreshToken), refresh(refreshToken)]);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(cookieToken(first)).toBe(cookieToken(second));
    expect(db.tokens.size).toBe(2);
    expect(activeTokens()).toHaveLength(1);
    expect(revokedSessions()).toHaveLength(0);
  });

  it('follows rotations made within the window to the current token', async () => {
    const { refreshToken } = await login();
    const second = await rotate(refreshToken);
    advance(2);
    const third = await rotate(second);

    expect(await rotate(refreshToken)).toBe(third);
    expect(db.tokens.size).toBe(3);
  });

  it('treats reuse after the window as a breach, even if it was reused inside it', async () => {
    const { refreshToken } = await login();
    const successor = await rotate(refreshToken);
    advance(9);
    await refresh(refreshToken).expect(200);

    advance(2);
    const response = await refresh(refreshToken).expect(401);

    expect(response.body.error.message).toBe('Security breach detected. Please login again.');
    expect(revokedSessions()).toHaveLength(1);
    await refresh(successor).expect(401);
  });

  it.each([
    [
      'logout',
      async (accessToken: string) => {
        await request(app.getHttpServer())
          .post('/auth/logout')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(204);
      },
    ],
    [
      'password recovery',
      async () => {
        await app.get(SessionRepository).revokeAllByUserId(user.id);
        await app.get(RefreshTokenRepository).revokeAllByUserId(user.id);
      },
    ],
    [
      'session revocation',
      async () => {
        await app.get(SessionRepository).revoke('session-1');
      },
    ],
    [
      'session expiry',
      async () => {
        db.sessions.get('session-1')!.expiresAt = new Date(Date.now() - 1);
      },
    ],
  ])('rejects a just-rotated token after %s', async (_, invalidate) => {
    const { accessToken, refreshToken } = await login();
    const successor = await rotate(refreshToken);

    await invalidate(accessToken);

    await refresh(refreshToken).expect(401);
    await refresh(successor).expect(401);
  });

  it('rejects a token that was revoked without being rotated', async () => {
    const { refreshToken } = await login();
    await app.get(RefreshTokenRepository).revokeAllBySessionId('session-1');

    await refresh(refreshToken).expect(401);
  });

  describe('POST /auth/logout', () => {
    const expireAccessToken = () => advance(60 * 60);
    const logout = ({ accessToken, refreshToken }: Partial<AuthTokens>) => {
      const req = request(app.getHttpServer()).post('/auth/logout');
      if (accessToken) void req.set('Authorization', `Bearer ${accessToken}`);
      if (refreshToken) void req.set('Cookie', `refreshToken=${refreshToken}`);
      return req;
    };
    const disconnectedSessions = () =>
      vi.spyOn(app.get(PlaybackGateway), 'disconnectSession').mockImplementation(() => {});
    const forge = (payload: object) =>
      new JwtService().signAsync(payload, { secret: 'not-the-secret', expiresIn: '1d' });

    it.each([
      ['an expired access token', (tokens: AuthTokens) => tokens],
      ['no access token', ({ refreshToken }: AuthTokens) => ({ refreshToken })],
    ])('ends the session with %s', async (_, credentials) => {
      const tokens = await login();
      const disconnect = disconnectedSessions();
      expireAccessToken();

      const response = await logout(credentials(tokens)).expect(204);

      expect(cookieToken(response)).toBe('');
      expect(response.get('Set-Cookie')?.join()).toContain('refreshToken=;');
      expect(revokedSessions()).toHaveLength(1);
      expect(activeTokens()).toHaveLength(0);
      expect(disconnect).toHaveBeenCalledWith('session-1');
      await refresh(tokens.refreshToken).expect(401);
    });

    it.each([
      ['inside', 2],
      ['after', 60],
    ])('ends the session with a token rotated out, %s the reuse window', async (_, seconds) => {
      const { refreshToken } = await login();
      const successor = await rotate(refreshToken);
      advance(seconds);

      await logout({ refreshToken }).expect(204);

      expect(revokedSessions()).toHaveLength(1);
      expect(activeTokens()).toHaveLength(0);
      await refresh(successor).expect(401);
      await refresh(refreshToken).expect(401);
    });

    it('ends only the session the token belongs to', async () => {
      const first = await login();
      const second = await login();

      await logout({ refreshToken: second.refreshToken }).expect(204);

      expect(revokedSessions().map((session) => session.id)).toEqual(['session-2']);
      await rotate(first.refreshToken);
    });

    it('ends both sessions when the access token and the cookie name different ones', async () => {
      const inMemory = await login();
      const inCookie = await login();

      await logout({
        accessToken: inMemory.accessToken,
        refreshToken: inCookie.refreshToken,
      }).expect(204);

      expect(revokedSessions()).toHaveLength(2);
    });

    it.each([
      ['signed with another secret', () => forge({ sub: user.id, sessionId: 'session-1' })],
      [
        'signed by us but never stored',
        () =>
          app
            .get(JwtService)
            .signAsync(
              { sub: user.id, sessionId: 'session-1' },
              { secret: process.env.JWT_REFRESH_SECRET, expiresIn: '1d' },
            ),
      ],
      ['not a JWT', () => Promise.resolve('junk')],
    ])('revokes nothing for a token %s, but clears the cookie', async (_, makeToken) => {
      await login();
      const token = await makeToken();

      const response = await logout({ accessToken: token, refreshToken: token }).expect(204);

      expect(response.get('Set-Cookie')?.join()).toContain('refreshToken=;');
      expect(revokedSessions()).toHaveLength(0);
      expect(activeTokens()).toHaveLength(1);
    });

    // A cross-site form post carries no SameSite=Lax cookie, so it must not be able to drop it.
    it('leaves the cookie alone when the request brings no credentials', async () => {
      await login();

      const response = await logout({}).expect(204);

      expect(response.get('Set-Cookie')).toBeUndefined();
      expect(revokedSessions()).toHaveLength(0);
    });

    it('clears the cookie even when the revocation fails', async () => {
      const { refreshToken } = await login();
      prismaMock.client.session.update.mockRejectedValueOnce(new Error('Database down'));

      const response = await logout({ refreshToken }).expect(500);

      expect(response.get('Set-Cookie')?.join()).toContain('refreshToken=;');
    });
  });

  it('rejects any reuse when the window is 0', async () => {
    const config = app.get(ConfigService);
    const getOrThrow = config.getOrThrow.bind(config);
    vi.spyOn(config, 'getOrThrow').mockImplementation((key) =>
      key === 'REFRESH_TOKEN_REUSE_GRACE_SECONDS' ? 0 : getOrThrow(key),
    );
    const { refreshToken } = await login();
    await rotate(refreshToken);

    await refresh(refreshToken).expect(401);
    expect(revokedSessions()).toHaveLength(1);
  });
});
