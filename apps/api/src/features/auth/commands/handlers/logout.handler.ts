import { CommandHandler, EventBus, ICommandHandler } from '@nestjs/cqrs';
import { RefreshTokenRepository } from '../../../../shared/repositories/refresh-token.repository';
import { SessionRepository } from '../../../../shared/repositories/session.repository';
import { SessionRevokedEvent } from '../../events/session-revoked.event';
import { LogoutCommand } from '../impl/logout.command';

@CommandHandler(LogoutCommand)
export class LogoutHandler implements ICommandHandler<LogoutCommand> {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly refreshTokenRepository: RefreshTokenRepository,
    private readonly eventBus: EventBus,
  ) {}

  async execute(command: LogoutCommand) {
    const { sessionId } = command;

    await Promise.all([
      this.sessionRepository.revoke(sessionId),
      this.refreshTokenRepository.revokeAllBySessionId(sessionId),
    ]);

    this.eventBus.publish(new SessionRevokedEvent(sessionId));

    return { success: true };
  }
}
