import { ConfigService } from '@nestjs/config';
import { createMock } from '@repo/testing/nestjs';
import { describe, expect, it } from 'vitest';
import { RefreshTokenRepository } from '../../../shared/repositories/refresh-token.repository';
import { SessionRepository } from '../../../shared/repositories/session.repository';
import { SESSION_RETENTION_MS, SessionCleanupService } from './session-cleanup.service';

describe('SessionCleanupService', () => {
  const setup = () => {
    const sessions = createMock<SessionRepository>();
    const tokens = createMock<RefreshTokenRepository>();
    const service = new SessionCleanupService(sessions, tokens, createMock<ConfigService>());
    return { sessions, tokens, service };
  };

  it('deletes with a retention cutoff and is safe to run twice', async () => {
    const { sessions, tokens, service } = setup();
    sessions.deleteExpired.mockResolvedValueOnce(3).mockResolvedValueOnce(0);
    tokens.deleteRevokedBefore.mockResolvedValueOnce(5).mockResolvedValueOnce(0);
    const now = new Date('2026-01-10T00:00:00Z');

    expect(await service.runCleanup(now)).toEqual({ sessions: 3, refreshTokens: 5 });
    expect(await service.runCleanup(now)).toEqual({ sessions: 0, refreshTokens: 0 });

    const cutoff = new Date(now.getTime() - SESSION_RETENTION_MS);
    expect(sessions.deleteExpired).toHaveBeenCalledWith(cutoff);
    expect(tokens.deleteRevokedBefore).toHaveBeenCalledWith(cutoff);
  });

  it('swallows repository errors so the timer keeps running', async () => {
    const { tokens, service } = setup();
    tokens.deleteRevokedBefore.mockRejectedValue(new Error('db down'));
    expect(await service.runCleanup()).toEqual({ sessions: 0, refreshTokens: 0 });
  });
});
