import type { INestApplication } from '@nestjs/common';
import { Gender } from '@repo/db';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TokenService } from '../src/features/auth/services/token.service';
import { RefreshTokenRepository } from '../src/shared/repositories/refresh-token.repository';
import { HashingService } from '../src/shared/services/hashing.service';
import { PrismaService } from '../src/shared/services/prisma.service';
import { createIntegrationApp } from './test-utils';

// Set AUTH_TEST_DATABASE_URL to a disposable database with Prisma migrations applied.
const databaseUrl = process.env.AUTH_TEST_DATABASE_URL;
const prefix = `f2_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
const password = 'Password123!';
const newPassword = 'NewPassword123!';

describe.skipIf(!databaseUrl)('Auth with PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let hashing: HashingService;

  beforeAll(async () => {
    const originalDatabaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = databaseUrl!;
    try {
      const setup = await createIntegrationApp((builder) =>
        builder.overrideProvider(PrismaService).useClass(PrismaService),
      );
      app = setup.app;
      prisma = app.get(PrismaService);
      hashing = app.get(HashingService);
    } finally {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    if (!app) return;
    try {
      await prisma.client.user.deleteMany({ where: { username: { startsWith: prefix } } });
    } finally {
      await app.close();
    }
  });

  const registration = (suffix: string) => ({
    username: `${prefix}_${suffix}`,
    email: `${prefix}_${suffix}@example.com`,
    password,
    firstName: 'Test',
    lastName: 'User',
    birthDate: '1990-01-01',
    gender: Gender.male,
  });

  it.each([
    ['email', 'Email already exists'],
    ['username', 'Username already exists'],
  ] as const)('returns 409 when two registrations race on %s', async (field, message) => {
    const first = registration(`${field}_1`);
    const second = { ...registration(`${field}_2`), [field]: first[field] };

    // Both handlers must finish the preflight checks before either writes.
    const realHash = hashing.hash.bind(hashing);
    const barrier = Promise.withResolvers<void>();
    let waiting = 0;
    const waitForOtherRequest = async (value: string) => {
      if (++waiting === 2) barrier.resolve();
      await barrier.promise;
      return realHash(value);
    };
    vi.spyOn(hashing, 'hash')
      .mockImplementationOnce(waitForOtherRequest)
      .mockImplementationOnce(waitForOtherRequest);

    const register = (data: typeof first) =>
      request(app.getHttpServer()).post('/auth/register').send(data).timeout(4000);
    const responses = await Promise.all([register(first), register(second)]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 409)?.body.error.message).toBe(message);
    expect(
      await prisma.client.user.count({
        where: { username: { in: [first.username, second.username] } },
      }),
    ).toBe(1);
    expect(
      await prisma.client.emailAddress.count({
        where: { email: { in: [first.email, second.email] } },
      }),
    ).toBe(1);
  });

  it('gives two parallel refreshes of one token the same successor', async () => {
    const { email: _email, username, ...data } = registration('refresh');
    const user = await prisma.client.user.create({
      data: { ...data, username, password: await hashing.hash(data.password) },
    });
    const tokens = app.get(TokenService);
    const { refreshToken } = await tokens.generateAuthTokens(user.id, username);

    // Both requests must see the token as active before either rotates it.
    const realVerify = tokens.verifyRefreshToken.bind(tokens);
    const barrier = Promise.withResolvers<void>();
    let waiting = 0;
    vi.spyOn(tokens, 'verifyRefreshToken').mockImplementation(async (token) => {
      const decoded = await realVerify(token);
      if (++waiting === 2) barrier.resolve();
      await barrier.promise;
      return decoded;
    });

    const refresh = () =>
      request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', `refreshToken=${refreshToken}`)
        .timeout(4000);
    const responses = await Promise.all([refresh(), refresh()]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    const [first, second] = responses.map(
      (response) => /refreshToken=([^;]+)/.exec(String(response.get('Set-Cookie')))?.[1],
    );
    expect(first).toBeDefined();
    expect(second).toBe(first);
    const session = { userId: user.id };
    expect(await prisma.client.refreshToken.count({ where: { session } })).toBe(2);
    expect(await prisma.client.refreshToken.count({ where: { session, revokedAt: null } })).toBe(1);
    expect(await prisma.client.session.count({ where: { ...session, revokedAt: null } })).toBe(1);
  });

  it('rolls back a failed reset and revokes both devices after a successful retry', async () => {
    const { email, username, ...data } = registration('reset');
    const originalHash = await hashing.hash(data.password);
    const user = await prisma.client.user.create({
      data: {
        ...data,
        username,
        password: originalHash,
        emailAddresses: { create: { email, status: 'verified' } },
      },
    });
    const tokens = app.get(TokenService);
    const devices = await Promise.all([
      tokens.generateAuthTokens(user.id, username),
      tokens.generateAuthTokens(user.id, username),
    ]);

    const otpCode = '12345678';
    const redis = app.get('REDIS_CLIENT');
    let storedOtp: string | null;
    redis.get.mockImplementation(async () => storedOtp);
    redis.del.mockImplementation(async () => {
      storedOtp = null;
      return 1;
    });

    const refreshTokens = app.get(RefreshTokenRepository);
    const realRevoke = refreshTokens.revokeAllByUserId.bind(refreshTokens);
    vi.spyOn(refreshTokens, 'revokeAllByUserId').mockImplementationOnce(async (userId) => {
      await realRevoke(userId);
      throw new Error('test failure after revocation writes');
    });

    const reset = (code: string) =>
      request(app.getHttpServer())
        .post('/auth/recover-password')
        .send({ email, otpCode: code, newPassword });
    const countRevoked = async () => [
      await prisma.client.session.count({ where: { userId: user.id, revokedAt: { not: null } } }),
      await prisma.client.refreshToken.count({
        where: { session: { userId: user.id }, revokedAt: { not: null } },
      }),
    ];

    storedOtp = await hashing.hash(otpCode);
    const failure = await reset(otpCode).expect(500);
    expect(failure.body.error.message).toBe('Failed to reset password');
    expect((await prisma.client.user.findUniqueOrThrow({ where: { id: user.id } })).password).toBe(
      originalHash,
    );
    expect(await countRevoked()).toEqual([0, 0]);
    for (const device of devices) {
      await expect(tokens.authenticateWithAccessToken(device.accessToken)).resolves.toBeDefined();
      await expect(tokens.verifyRefreshToken(device.refreshToken)).resolves.toMatchObject({
        isRevoked: false,
      });
    }

    const freshCode = '87654321';
    storedOtp = await hashing.hash(freshCode);
    await reset(freshCode).expect(200);
    await reset(freshCode).expect(400);
    expect(await countRevoked()).toEqual([2, 2]);
    for (const device of devices) {
      await expect(tokens.authenticateWithAccessToken(device.accessToken)).rejects.toThrow(
        'Invalid token',
      );
      await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', `refreshToken=${device.refreshToken}`)
        .expect(401);
    }

    const login = (value: string) =>
      request(app.getHttpServer()).post('/auth/login').send({ email, password: value });
    await login(password).expect(401);
    await login(newPassword).expect(200);
  });
});
