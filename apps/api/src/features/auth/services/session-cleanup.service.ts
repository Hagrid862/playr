import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RefreshTokenRepository } from '../../../shared/repositories/refresh-token.repository';
import { SessionRepository } from '../../../shared/repositories/session.repository';

/** How long expired/revoked sessions and rotated tokens are kept (reuse/breach diagnostics). */
export const SESSION_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Periodically removes expired sessions and revoked refresh tokens past retention.
 * Deletes are idempotent, so running on several API instances is safe (just redundant).
 */
@Injectable()
export class SessionCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SessionCleanupService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly refreshTokenRepository: RefreshTokenRepository,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    if (this.config.get('NODE_ENV') === 'test') return;
    this.timer = setInterval(() => void this.runCleanup(), SESSION_CLEANUP_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async runCleanup(now: Date = new Date()): Promise<{ sessions: number; refreshTokens: number }> {
    const cutoff = new Date(now.getTime() - SESSION_RETENTION_MS);
    try {
      // Tokens first: sessions cascade-delete the rest, so counts stay meaningful.
      const refreshTokens = await this.refreshTokenRepository.deleteRevokedBefore(cutoff);
      const sessions = await this.sessionRepository.deleteExpired(cutoff);
      this.logger.log(`Cleanup removed ${sessions} sessions and ${refreshTokens} refresh tokens`);
      return { sessions, refreshTokens };
    } catch (error) {
      this.logger.error(
        `Session cleanup failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { sessions: 0, refreshTokens: 0 };
    }
  }
}
