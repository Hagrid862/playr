import { EventBus } from '@nestjs/cqrs';
import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { userBuilder } from '@repo/testing/builders';
import { createMock, DeepMocked } from '@repo/testing/nestjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionRepository } from '../../../../shared/repositories/session.repository';
import { UserRepository } from '../../../../shared/repositories/user.repository';
import { TokenService } from '../../services/token.service';
import { RefreshTokensCommand } from '../impl/refresh-tokens.command';
import { RefreshTokensHandler } from './refresh-tokens.handler';

describe('RefreshTokensHandler', () => {
  let handler: RefreshTokensHandler;
  let tokenService: DeepMocked<TokenService>;
  let sessionRepository: DeepMocked<SessionRepository>;
  let userRepository: DeepMocked<UserRepository>;

  beforeEach(async () => {
    tokenService = createMock<TokenService>();
    sessionRepository = createMock<SessionRepository>();
    userRepository = createMock<UserRepository>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RefreshTokensHandler,
        { provide: TokenService, useValue: tokenService },
        { provide: SessionRepository, useValue: sessionRepository },
        { provide: UserRepository, useValue: userRepository },
        { provide: EventBus, useValue: createMock<EventBus>() },
      ],
    }).compile();

    handler = module.get<RefreshTokensHandler>(RefreshTokensHandler);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('should be defined', () => {
    expect(handler).toBeDefined();
  });

  describe('execute', () => {
    const mockRefreshToken = 'valid-refresh-token';
    const mockUserId = 'user-123';
    const mockSessionId = 'session-123';

    it('should successfully refresh tokens', async () => {
      // Arrange
      tokenService.verifyRefreshToken.mockResolvedValue({
        userId: mockUserId,
        sessionId: mockSessionId,
        isRevoked: false,
      });

      userRepository.getById.mockResolvedValue(
        userBuilder({ id: mockUserId, username: 'test-user' }),
      );

      tokenService.rotateRefreshToken.mockResolvedValue({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      });

      const command = new RefreshTokensCommand(mockRefreshToken);

      // Act
      const result = await handler.execute(command);

      // Assert
      expect(tokenService.verifyRefreshToken).toHaveBeenCalledWith(mockRefreshToken);
      expect(userRepository.getById).toHaveBeenCalledWith(mockUserId);
      expect(tokenService.rotateRefreshToken).toHaveBeenCalledWith(
        mockUserId,
        'test-user',
        mockSessionId,
        mockRefreshToken,
      );
      expect(result).toEqual({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      });
    });

    it('should propagate UnauthorizedException from tokenService.verifyRefreshToken', async () => {
      // Arrange
      tokenService.verifyRefreshToken.mockRejectedValue(new UnauthorizedException('Invalid token'));
      const command = new RefreshTokensCommand(mockRefreshToken);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow(
        new UnauthorizedException('Invalid token'),
      );
    });

    it('should revoke the session when a spent token is outside the grace window', async () => {
      // Arrange
      tokenService.verifyRefreshToken.mockResolvedValue({
        userId: mockUserId,
        sessionId: mockSessionId,
        isRevoked: true,
      });
      tokenService.reissueRotatedTokens.mockResolvedValue(null);
      sessionRepository.revoke.mockResolvedValue({ id: mockSessionId } as never);
      const command = new RefreshTokensCommand(mockRefreshToken);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow(UnauthorizedException);
      await expect(handler.execute(command)).rejects.toThrow(
        'Security breach detected. Please login again.',
      );
      expect(sessionRepository.revoke).toHaveBeenCalledWith(mockSessionId);
    });

    it.each([
      ['an already rotated token', true],
      ['a token rotated by a concurrent request', false],
    ])('should return the successor for %s within the window', async (_, isRevoked) => {
      tokenService.verifyRefreshToken.mockResolvedValue({
        userId: mockUserId,
        sessionId: mockSessionId,
        isRevoked,
      });
      userRepository.getById.mockResolvedValue(userBuilder({ id: mockUserId }));
      tokenService.rotateRefreshToken.mockResolvedValue(null);
      const successor = { accessToken: 'access', refreshToken: 'successor' };
      tokenService.reissueRotatedTokens.mockResolvedValue(successor);

      await expect(handler.execute(new RefreshTokensCommand(mockRefreshToken))).resolves.toEqual(
        successor,
      );
      expect(tokenService.reissueRotatedTokens).toHaveBeenCalledWith(
        mockUserId,
        mockSessionId,
        mockRefreshToken,
      );
      expect(sessionRepository.revoke).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException if user not found', async () => {
      // Arrange
      tokenService.verifyRefreshToken.mockResolvedValue({
        userId: mockUserId,
        sessionId: mockSessionId,
        isRevoked: false,
      });
      userRepository.getById.mockResolvedValue(null);
      const command = new RefreshTokensCommand(mockRefreshToken);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow(UnauthorizedException);
      await expect(handler.execute(command)).rejects.toThrow('User not found');
    });
  });
});
