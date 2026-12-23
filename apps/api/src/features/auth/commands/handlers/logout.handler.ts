import { UnauthorizedException } from '@nestjs/common';
import { CommandHandler, EventBus, ICommandHandler } from '@nestjs/cqrs';
import { RefreshTokenRepository } from '../../../../shared/repositories/refresh-token.repository';
import { SessionRepository } from '../../../../shared/repositories/session.repository';
import { SessionRevokedEvent } from '../../events/session-revoked.event';
import { TokenService } from '../../services/token.service';
import { LogoutCommand } from '../impl/logout.command';

@CommandHandler(LogoutCommand)
export class LogoutHandler implements ICommandHandler<LogoutCommand> {
  constructor(
    private readonly tokenService: TokenService,
    private readonly sessionRepository: SessionRepository,
    private readonly refreshTokenRepository: RefreshTokenRepository,
    private readonly eventBus: EventBus,
  ) {}

  /**
   * Ends every session the caller holds a credential for. Each token proves only its own session,
   * and a request without a usable one has nothing to end.
   */
  async execute(command: LogoutCommand) {
    const { refreshToken, accessToken } = command;

    const sessionIds = await Promise.all([
      refreshToken ? this.tokenService.findSessionIdByRefreshToken(refreshToken) : null,
      accessToken ? this.findSessionIdByAccessToken(accessToken) : null,
    ]);

    await Promise.all(
      [...new Set(sessionIds)]
        .filter((sessionId) => sessionId !== null)
        .map((sessionId) => this.endSession(sessionId)),
    );

    return { success: true };
  }

  /** An expired or already revoked access token identifies nothing. */
  private async findSessionIdByAccessToken(accessToken: string): Promise<string | null> {
    try {
      const { sessionId } = await this.tokenService.authenticateWithAccessToken(accessToken);
      return sessionId ?? null;
    } catch (error) {
      if (error instanceof UnauthorizedException) return null;
      throw error;
    }
  }

  private async endSession(sessionId: string): Promise<void> {
    await Promise.all([
      this.sessionRepository.revoke(sessionId),
      this.refreshTokenRepository.revokeAllBySessionId(sessionId),
    ]);

    this.eventBus.publish(new SessionRevokedEvent(sessionId));
  }
}
