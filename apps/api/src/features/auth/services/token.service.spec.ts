import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from '@/common/types/jwt.types';
import { Test, TestingModule } from '@nestjs/testing';
import { refreshTokenBuilder, sessionBuilder, userBuilder } from '@repo/testing/builders';
import { createMock, DeepMocked } from '@repo/testing/nestjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RefreshTokenRepository } from '../../../shared/repositories/refresh-token.repository';
import { SessionRepository } from '../../../shared/repositories/session.repository';
import { UserRepository } from '../../../shared/repositories/user.repository';
import { PrismaService } from '../../../shared/services/prisma.service';
import { UnitOfWorkService } from '../../../shared/services/unit-of-work.service';
import { TokenService } from './token.service';

const hashed = (t: string) => TokenService.hashRefreshToken(t);

describe('TokenService', () => {
  let service: TokenService;
  let jwtService: DeepMocked<JwtService>;
  let configService: DeepMocked<ConfigService>;
  let sessionRepository: DeepMocked<SessionRepository>;
  let refreshTokenRepository: DeepMocked<RefreshTokenRepository>;
  let userRepository: DeepMocked<UserRepository>;
  let unitOfWork: DeepMocked<UnitOfWorkService>;
  let graceSeconds: number;

  beforeEach(async () => {
    jwtService = createMock<JwtService>();
    configService = createMock<ConfigService>();
    sessionRepository = createMock<SessionRepository>();
    refreshTokenRepository = createMock<RefreshTokenRepository>();
    userRepository = createMock<UserRepository>();
    unitOfWork = createMock<UnitOfWorkService>();
    graceSeconds = 10;

    // Mock unit of work transaction
    unitOfWork.runInTransaction.mockImplementation((work) => work());

    // Mock config
    const configSecret = (key: string) => {
      if (key.includes('SECRET')) return 'secret';
      if (key.includes('EXPIRES_IN')) return '1h';
      if (key === 'REFRESH_TOKEN_REUSE_GRACE_SECONDS') return graceSeconds as never;
      return null;
    };
    configService.get.mockImplementation(configSecret);
    configService.getOrThrow.mockImplementation((key: string) => {
      const v = configSecret(key);
      if (v === null || v === undefined) {
        throw new Error(`Missing config: ${key}`);
      }
      return v;
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TokenService,
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configService },
        { provide: SessionRepository, useValue: sessionRepository },
        { provide: RefreshTokenRepository, useValue: refreshTokenRepository },
        { provide: UserRepository, useValue: userRepository },
        { provide: UnitOfWorkService, useValue: unitOfWork },
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();

    service = module.get<TokenService>(TokenService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('generateAuthTokens', () => {
    it('should generate tokens for a new session', async () => {
      // Arrange
      jwtService.signAsync.mockResolvedValue('mock-token');
      sessionRepository.create.mockResolvedValue(sessionBuilder({ id: 'new-session-id' }));

      // Act
      const result = await service.generateAuthTokens('user-123', 'username');

      // Assert
      expect(sessionRepository.create).toHaveBeenCalled();
      expect(jwtService.signAsync).toHaveBeenCalledTimes(2);
      expect(refreshTokenRepository.create).toHaveBeenCalledWith({
        token: hashed('mock-token'),
        session: { connect: { id: 'new-session-id' } },
      });
      expect(sessionRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ expiresAt: expect.any(Date) }),
      );
      expect(result).toEqual({
        accessToken: 'mock-token',
        refreshToken: 'mock-token',
      });
    });

    it('should give every refresh token a unique id', async () => {
      jwtService.signAsync.mockResolvedValue('t');
      sessionRepository.create.mockResolvedValue(sessionBuilder({ id: 'session-1' }));

      await service.generateAuthTokens('user-123', 'username');
      await service.generateAuthTokens('user-123', 'username');

      const ids = jwtService.signAsync.mock.calls
        .map((call) => (call[1] as { jwtid?: string }).jwtid)
        .filter(Boolean);
      expect(new Set(ids).size).toBe(2);
    });
  });

  describe('rotateRefreshToken', () => {
    const rotate = () => service.rotateRefreshToken('user-123', 'username', 'session-1', 'old');

    it('should revoke the old token and store the successor', async () => {
      jwtService.signAsync.mockResolvedValue('new-token');
      refreshTokenRepository.revokeActiveByToken.mockResolvedValue(true);

      await expect(rotate()).resolves.toEqual({
        accessToken: 'new-token',
        refreshToken: 'new-token',
      });

      expect(sessionRepository.create).not.toHaveBeenCalled();
      expect(refreshTokenRepository.revokeActiveByToken).toHaveBeenCalledWith(
        hashed('old'),
        expect.any(Date),
      );
      expect(refreshTokenRepository.create).toHaveBeenCalledWith({
        token: hashed('new-token'),
        session: { connect: { id: 'session-1' } },
      });
    });

    it('should store nothing when another request already rotated the token', async () => {
      jwtService.signAsync.mockResolvedValue('new-token');
      refreshTokenRepository.revokeActiveByToken.mockResolvedValue(false);

      await expect(rotate()).resolves.toBeNull();
      expect(refreshTokenRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('reissueRotatedTokens', () => {
    it('should be disabled when the grace period is 0', async () => {
      graceSeconds = 0;
      refreshTokenRepository.getByToken.mockResolvedValue(
        refreshTokenBuilder({ revokedAt: new Date() }),
      );

      await expect(
        service.reissueRotatedTokens('user-123', 'session-1', 'old'),
      ).resolves.toBeNull();
      expect(refreshTokenRepository.getByToken).not.toHaveBeenCalled();
    });
  });

  describe('verifyRefreshToken', () => {
    const mockToken = 'some-jwt-token';
    const mockPayload = { sub: 'user-123', sessionId: 'session-123' };

    it('should return decoded info if token and session are valid', async () => {
      // Arrange
      jwtService.verifyAsync.mockResolvedValue(mockPayload);
      refreshTokenRepository.getByToken.mockResolvedValue(
        refreshTokenBuilder({ revokedAt: null, deletedAt: null }),
      );
      sessionRepository.getById.mockResolvedValue(
        sessionBuilder({
          userId: mockPayload.sub,
          revokedAt: null,
          deletedAt: null,
        }),
      );

      // Act
      const result = await service.verifyRefreshToken(mockToken);

      // Assert
      expect(result).toEqual({
        userId: mockPayload.sub,
        sessionId: mockPayload.sessionId,
        isRevoked: false,
      });
    });

    it('should throw UnauthorizedException if JWT verification fails', async () => {
      // Arrange
      jwtService.verifyAsync.mockRejectedValue(new Error('Invalid token'));

      // Act
      const promise = service.verifyRefreshToken(mockToken);

      // Assert
      await expect(promise).rejects.toThrow(UnauthorizedException);
      await expect(promise).rejects.toThrow('Invalid token');
    });

    it('should throw UnauthorizedException if token is not found in database', async () => {
      // Arrange
      jwtService.verifyAsync.mockResolvedValue(mockPayload);
      refreshTokenRepository.getByToken.mockResolvedValue(null);

      // Act & Assert
      const promise = service.verifyRefreshToken(mockToken);
      await expect(promise).rejects.toThrow(UnauthorizedException);
      await expect(promise).rejects.toThrow('Invalid token');
    });

    it('should return isRevoked: true if token is revoked in database', async () => {
      // Arrange
      jwtService.verifyAsync.mockResolvedValue(mockPayload);
      refreshTokenRepository.getByToken.mockResolvedValue(
        refreshTokenBuilder({ revokedAt: new Date() }),
      );

      // Act
      const result = await service.verifyRefreshToken(mockToken);

      // Assert
      expect(result).toEqual({
        userId: mockPayload.sub,
        sessionId: mockPayload.sessionId,
        isRevoked: true,
      });
    });

    it('should return isRevoked: true if session is revoked in database', async () => {
      // Arrange
      jwtService.verifyAsync.mockResolvedValue(mockPayload);
      refreshTokenRepository.getByToken.mockResolvedValue(refreshTokenBuilder({ revokedAt: null }));
      sessionRepository.getById.mockResolvedValue(
        sessionBuilder({ userId: mockPayload.sub, revokedAt: new Date() }),
      );

      // Act
      const result = await service.verifyRefreshToken(mockToken);

      // Assert
      expect(result?.isRevoked).toBe(true);
    });

    it('should throw UnauthorizedException if session is deleted', async () => {
      // Arrange
      jwtService.verifyAsync.mockResolvedValue(mockPayload);
      refreshTokenRepository.getByToken.mockResolvedValue(refreshTokenBuilder({ revokedAt: null }));
      sessionRepository.getById.mockResolvedValue(null);

      // Act & Assert
      const promise = service.verifyRefreshToken(mockToken);
      await expect(promise).rejects.toThrow(UnauthorizedException);
      await expect(promise).rejects.toThrow('Invalid token');
    });

    it("should throw UnauthorizedException if session user doesn't match payload userUID", async () => {
      // Arrange
      jwtService.verifyAsync.mockResolvedValue(mockPayload);
      refreshTokenRepository.getByToken.mockResolvedValue(refreshTokenBuilder({ revokedAt: null }));
      sessionRepository.getById.mockResolvedValue(sessionBuilder({ userId: 'other-user' }));

      // Act & Assert
      const promise = service.verifyRefreshToken(mockToken);
      await expect(promise).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('verifyAccessToken', () => {
    const mockToken = 'access-token';
    const mockPayload: JwtPayload = {
      sub: 'user-123',
      sessionId: 'session-123',
      username: 'john',
      iat: 1,
      exp: 2,
    };

    it('should return payload for a valid access token', async () => {
      jwtService.verifyAsync.mockResolvedValue(mockPayload);

      const result = await service.verifyAccessToken(mockToken);

      expect(result).toEqual(mockPayload);
      expect(configService.getOrThrow).toHaveBeenCalledWith('JWT_ACCESS_SECRET');
    });

    it('should throw UnauthorizedException if sub is missing in payload', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sessionId: 'session-123',
        username: 'john',
        iat: 1,
        exp: 2,
      });

      await expect(service.verifyAccessToken(mockToken)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if sessionId is missing in payload', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-123',
        username: 'john',
        iat: 1,
        exp: 2,
      });

      await expect(service.verifyAccessToken(mockToken)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if verification fails', async () => {
      jwtService.verifyAsync.mockRejectedValue(new Error('Invalid signature'));

      await expect(service.verifyAccessToken(mockToken)).rejects.toThrow(UnauthorizedException);
    });

    it('should rethrow UnauthorizedException', async () => {
      jwtService.verifyAsync.mockRejectedValue(new UnauthorizedException('Specific reason'));

      await expect(service.verifyAccessToken(mockToken)).rejects.toThrow('Specific reason');
    });
  });

  describe('findSessionIdByRefreshToken', () => {
    beforeEach(() => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 'user-id', sessionId: 'session-id' });
    });

    it.each([
      ['active', null],
      ['rotated or revoked', new Date()],
    ])('names the session of an %s token', async (_, revokedAt) => {
      refreshTokenRepository.getByToken.mockResolvedValue({
        sessionId: 'session-id',
        revokedAt,
      } as never);

      await expect(service.findSessionIdByRefreshToken('token')).resolves.toBe('session-id');
      expect(refreshTokenRepository.getByToken).toHaveBeenCalledWith(
        TokenService.hashRefreshToken('token'),
      );
    });

    it('names nothing for a token that was never stored', async () => {
      refreshTokenRepository.getByToken.mockResolvedValue(null);

      await expect(service.findSessionIdByRefreshToken('token')).resolves.toBeNull();
    });

    it('does not look up a token with a bad signature', async () => {
      jwtService.verifyAsync.mockRejectedValue(new Error('invalid signature'));

      await expect(service.findSessionIdByRefreshToken('token')).resolves.toBeNull();
      expect(refreshTokenRepository.getByToken).not.toHaveBeenCalled();
    });

    it('passes a database error on instead of reporting no session', async () => {
      refreshTokenRepository.getByToken.mockRejectedValue(new Error('Database error'));

      await expect(service.findSessionIdByRefreshToken('token')).rejects.toThrow('Database error');
    });
  });

  describe('hashRefreshToken', () => {
    it('is deterministic, hex and never equals the input', () => {
      const h = TokenService.hashRefreshToken('abc');
      expect(h).toBe(TokenService.hashRefreshToken('abc'));
      expect(h).toMatch(/^[0-9a-f]{64}$/);
      expect(h).not.toBe('abc');
    });
  });

  describe('session expiry', () => {
    it('rejects refresh when the session has expired', async () => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 'user-123', sessionId: 'session-123' });
      refreshTokenRepository.getByToken.mockResolvedValue(refreshTokenBuilder({ revokedAt: null }));
      sessionRepository.getById.mockResolvedValue(
        sessionBuilder({ userId: 'user-123', expiresAt: new Date(Date.now() - 1000) }),
      );
      await expect(service.verifyRefreshToken('t')).rejects.toThrow('Session expired');
    });

    it('rejects authorization when the session has expired', async () => {
      sessionRepository.getById.mockResolvedValue(
        sessionBuilder({ userId: 'user-123', expiresAt: new Date(Date.now() - 1000) }),
      );
      await expect(
        service.toAuthenticatedUser({ sub: 'user-123', sessionId: 'session-123' } as JwtPayload),
      ).rejects.toThrow('Session expired');
    });
  });

  describe('toAuthenticatedUser', () => {
    const mockPayload: JwtPayload = {
      sub: 'user-123',
      sessionId: 'session-123',
      username: 'john',
      iat: 1,
      exp: 2,
    };
    const mockUser = userBuilder({ id: 'user-123' });
    const mockSession = sessionBuilder({ id: 'session-123', userId: 'user-123' });

    it('should return authenticated user for valid payload', async () => {
      sessionRepository.getById.mockResolvedValue(mockSession);
      userRepository.getById.mockResolvedValue(mockUser);

      const result = await service.toAuthenticatedUser(mockPayload);

      expect(result).toEqual({ user: mockUser, sessionId: 'session-123' });
    });

    it('should throw UnauthorizedException if session is missing', async () => {
      sessionRepository.getById.mockResolvedValue(null);

      await expect(service.toAuthenticatedUser(mockPayload)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if session belongs to another user', async () => {
      sessionRepository.getById.mockResolvedValue(sessionBuilder({ userId: 'another-user' }));

      await expect(service.toAuthenticatedUser(mockPayload)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if user is missing', async () => {
      sessionRepository.getById.mockResolvedValue(mockSession);
      userRepository.getById.mockResolvedValue(null);

      await expect(service.toAuthenticatedUser(mockPayload)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('authenticateWithAccessToken', () => {
    const mockToken = 'access-token';
    const mockPayload: JwtPayload = {
      sub: 'user-123',
      sessionId: 'session-123',
      username: 'john',
      iat: 1,
      exp: 2,
    };
    const mockUser = userBuilder({ id: 'user-123' });
    const mockSession = sessionBuilder({ id: 'session-123', userId: 'user-123' });

    it('should authenticate user with valid access token', async () => {
      jwtService.verifyAsync.mockResolvedValue(mockPayload);
      sessionRepository.getById.mockResolvedValue(mockSession);
      userRepository.getById.mockResolvedValue(mockUser);

      const result = await service.authenticateWithAccessToken(mockToken);

      expect(result).toEqual({ user: mockUser, sessionId: 'session-123' });
    });
  });
});
