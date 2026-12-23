import { UnauthorizedException } from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { createMock, DeepMocked } from '@repo/testing/nestjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RefreshTokenRepository } from '../../../../shared/repositories/refresh-token.repository';
import { SessionRepository } from '../../../../shared/repositories/session.repository';
import { SessionRevokedEvent } from '../../events/session-revoked.event';
import { TokenService } from '../../services/token.service';
import { LogoutCommand } from '../impl/logout.command';
import { LogoutHandler } from './logout.handler';

describe('LogoutHandler', () => {
  let handler: LogoutHandler;
  let tokenService: DeepMocked<TokenService>;
  let sessionRepository: DeepMocked<SessionRepository>;
  let refreshTokenRepository: DeepMocked<RefreshTokenRepository>;
  let eventBus: DeepMocked<EventBus>;

  beforeEach(async () => {
    tokenService = createMock<TokenService>();
    sessionRepository = createMock<SessionRepository>();
    refreshTokenRepository = createMock<RefreshTokenRepository>();
    eventBus = createMock<EventBus>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LogoutHandler,
        { provide: TokenService, useValue: tokenService },
        { provide: SessionRepository, useValue: sessionRepository },
        { provide: RefreshTokenRepository, useValue: refreshTokenRepository },
        { provide: EventBus, useValue: eventBus },
      ],
    }).compile();

    handler = module.get<LogoutHandler>(LogoutHandler);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const withAccessSession = (sessionId: string) =>
    tokenService.authenticateWithAccessToken.mockResolvedValue({ sessionId } as never);

  const expectEnded = (...sessionIds: string[]) => {
    expect(sessionRepository.revoke.mock.calls).toEqual(sessionIds.map((id) => [id]));
    expect(refreshTokenRepository.revokeAllBySessionId.mock.calls).toEqual(
      sessionIds.map((id) => [id]),
    );
    expect(eventBus.publish.mock.calls).toEqual(
      sessionIds.map((id) => [new SessionRevokedEvent(id)]),
    );
  };

  it('ends the session of the refresh token when the access token has expired', async () => {
    tokenService.findSessionIdByRefreshToken.mockResolvedValue('sid');
    tokenService.authenticateWithAccessToken.mockRejectedValue(new UnauthorizedException());

    await expect(handler.execute(new LogoutCommand('refresh', 'expired'))).resolves.toEqual({
      success: true,
    });

    expectEnded('sid');
  });

  it('ends the session of the access token when there is no refresh token', async () => {
    withAccessSession('sid');

    await handler.execute(new LogoutCommand(undefined, 'access'));

    expect(tokenService.findSessionIdByRefreshToken).not.toHaveBeenCalled();
    expectEnded('sid');
  });

  it('ends a session once when both tokens name it', async () => {
    tokenService.findSessionIdByRefreshToken.mockResolvedValue('sid');
    withAccessSession('sid');

    await handler.execute(new LogoutCommand('refresh', 'access'));

    expectEnded('sid');
  });

  it('ends both sessions when the tokens name different ones', async () => {
    tokenService.findSessionIdByRefreshToken.mockResolvedValue('cookie-session');
    withAccessSession('access-session');

    await handler.execute(new LogoutCommand('refresh', 'access'));

    expectEnded('cookie-session', 'access-session');
  });

  it('ends nothing without a usable token', async () => {
    tokenService.findSessionIdByRefreshToken.mockResolvedValue(null);

    await handler.execute(new LogoutCommand('unknown'));
    await handler.execute(new LogoutCommand());

    expectEnded();
  });

  it('does not treat a failed session lookup as an invalid access token', async () => {
    tokenService.authenticateWithAccessToken.mockRejectedValue(new Error('Database error'));

    await expect(handler.execute(new LogoutCommand(undefined, 'access'))).rejects.toThrow(
      'Database error',
    );
  });

  it('fails when the session cannot be revoked', async () => {
    tokenService.findSessionIdByRefreshToken.mockResolvedValue('sid');
    sessionRepository.revoke.mockRejectedValue(new Error('Database error'));

    await expect(handler.execute(new LogoutCommand('refresh'))).rejects.toThrow('Database error');
    expect(eventBus.publish).not.toHaveBeenCalled();
  });
});
