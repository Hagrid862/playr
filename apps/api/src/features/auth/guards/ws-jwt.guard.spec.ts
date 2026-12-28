import { TokenService } from '@/features/auth/services/token.service';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { userBuilder } from '@repo/testing/builders';
import { createMock, DeepMocked } from '@repo/testing/nestjs';
import { describe, expect, it, beforeEach, vi, afterEach } from 'vitest';
import { WsJwtGuard } from './ws-jwt.guard';

describe('WsJwtGuard', () => {
  let guard: WsJwtGuard;
  let tokenService: DeepMocked<TokenService>;

  const user = userBuilder();
  const authenticated = { user, sessionId: 'session-id' };

  const contextFor = (data: object) => {
    const context = createMock<ExecutionContext>();
    context.switchToWs.mockReturnValue({
      getClient: () => ({ handshake: { auth: { token: 'token-from-handshake' } }, data }),
    } as any);
    return context;
  };

  beforeEach(() => {
    tokenService = createMock<TokenService>();
    guard = new WsJwtGuard(tokenService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should check the session of the handshake, not the expiring access token', async () => {
    const data = { user: authenticated };
    const refreshed = { user: userBuilder({ id: user.id }), sessionId: 'session-id' };
    tokenService.toAuthenticatedUser.mockResolvedValue(refreshed);

    await expect(guard.canActivate(contextFor(data))).resolves.toBe(true);

    expect(tokenService.toAuthenticatedUser).toHaveBeenCalledWith({
      sub: user.id,
      sessionId: 'session-id',
    });
    expect(tokenService.authenticateWithAccessToken).not.toHaveBeenCalled();
    expect(data.user).toBe(refreshed);
  });

  it('should refuse a connection that never authenticated', async () => {
    await expect(guard.canActivate(contextFor({}))).rejects.toThrow(
      new WsException('Unauthorized: Not authenticated'),
    );
    expect(tokenService.toAuthenticatedUser).not.toHaveBeenCalled();
  });

  it('should refuse a session that is no longer valid', async () => {
    tokenService.toAuthenticatedUser.mockRejectedValue(
      new UnauthorizedException('Session expired'),
    );

    await expect(guard.canActivate(contextFor({ user: authenticated }))).rejects.toThrow(
      new WsException('Unauthorized: Session expired'),
    );
  });

  it('should throw Internal server error and log when an unexpected error occurs', async () => {
    const loggerSpy = vi.spyOn((guard as any).logger, 'error').mockImplementation(() => {});
    const error = new Error('Database connection failed');
    tokenService.toAuthenticatedUser.mockRejectedValue(error);

    await expect(guard.canActivate(contextFor({ user: authenticated }))).rejects.toThrow(
      'Internal server error',
    );
    expect(loggerSpy).toHaveBeenCalledWith(
      'WsJwtGuard: unexpected error — Database connection failed',
      error.stack,
    );
  });

  it('should handle non-Error objects being thrown gracefully', async () => {
    vi.spyOn((guard as any).logger, 'error').mockImplementation(() => {});
    tokenService.toAuthenticatedUser.mockRejectedValue('String error');

    await expect(guard.canActivate(contextFor({ user: authenticated }))).rejects.toThrow(
      'Internal server error',
    );
  });
});
