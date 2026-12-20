import { AuthenticatedUser } from '@/common/types/auth.types';
import { JwtPayload } from '@/common/types/jwt.types';
import { UserRepository } from '@/shared/repositories/user.repository';
import { parseDurationMs } from '@/common/utils/duration.util';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomUUID } from 'crypto';
import { RefreshTokenRepository } from '../../../shared/repositories/refresh-token.repository';
import { SessionRepository } from '../../../shared/repositories/session.repository';
import { UnitOfWorkService } from '../../../shared/services/unit-of-work.service';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly sessionRepository: SessionRepository,
    private readonly refreshTokenRepository: RefreshTokenRepository,
    private readonly userRepository: UserRepository,
    private readonly unitOfWork: UnitOfWorkService,
  ) {}

  /**
   * Refresh tokens are stored as SHA-256 digests, so a database leak does not expose usable
   * tokens. The JWT is high-entropy and signed, hence a fast unsalted hash is sufficient.
   * Rows written before hashing was introduced do not match and force a fresh login.
   */
  static hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private isExpired(session: { expiresAt: Date | null }): boolean {
    return !!session.expiresAt && session.expiresAt.getTime() <= Date.now();
  }

  async generateAuthTokens(
    userId: string,
    username: string,
    sessionId?: string,
    oldRefreshToken?: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    return this.unitOfWork.runInTransaction(async () => {
      let currentSessionId = sessionId;

      if (!currentSessionId) {
        // Absolute session lifetime, from the same setting as the refresh JWT and the cookie.
        const ttlMs = parseDurationMs(this.config.getOrThrow<string>('JWT_REFRESH_EXPIRES_IN'));
        const session = await this.sessionRepository.create({
          user: { connect: { id: userId } },
          expiresAt: new Date(Date.now() + ttlMs),
        });
        currentSessionId = session.id;
      }

      const payload = { sub: userId, username, sessionId: currentSessionId };

      const [accessToken, refreshToken] = await Promise.all([
        this.jwtService.signAsync(payload, {
          secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
          expiresIn: this.config.getOrThrow<string>('JWT_ACCESS_EXPIRES_IN') as never, // Using never to bypass legacy check, or better:
        }),
        this.jwtService.signAsync(payload, {
          secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
          expiresIn: this.config.getOrThrow<string>('JWT_REFRESH_EXPIRES_IN') as never,
          // `iat` has one-second resolution: without a unique id, two tokens issued for the same
          // session within a second are identical and collide on the unique token column.
          jwtid: randomUUID(),
        }),
      ]);

      if (oldRefreshToken) {
        await this.refreshTokenRepository.revokeByToken(
          TokenService.hashRefreshToken(oldRefreshToken),
        );
      }

      await this.refreshTokenRepository.create({
        token: TokenService.hashRefreshToken(refreshToken),
        session: { connect: { id: currentSessionId } },
      });

      return { accessToken, refreshToken };
    });
  }

  async verifyRefreshToken(
    token: string,
  ): Promise<{ userId: string; sessionId: string; isRevoked: boolean }> {
    try {
      const payload = await this.jwtService.verifyAsync(token, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });

      const refreshTokenRecord = await this.refreshTokenRepository.getByToken(
        TokenService.hashRefreshToken(token),
      );

      if (!refreshTokenRecord || refreshTokenRecord.deletedAt) {
        throw new UnauthorizedException('Invalid token');
      }

      if (refreshTokenRecord.revokedAt) {
        return {
          userId: payload.sub,
          sessionId: payload.sessionId,
          isRevoked: true,
        };
      }

      const session = await this.sessionRepository.getById(payload.sessionId);

      if (!session || session.deletedAt || session.userId !== payload.sub) {
        throw new UnauthorizedException('Invalid token');
      }

      if (this.isExpired(session)) {
        throw new UnauthorizedException('Session expired');
      }

      if (session.revokedAt) {
        return {
          userId: payload.sub,
          sessionId: payload.sessionId,
          isRevoked: true,
        };
      }

      return {
        userId: payload.sub,
        sessionId: payload.sessionId,
        isRevoked: false,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Invalid token');
    }
  }

  async verifyAccessToken(token: string): Promise<JwtPayload> {
    try {
      const payload = await this.jwtService.verifyAsync(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });

      if (!payload.sub || !payload.sessionId) {
        throw new UnauthorizedException('Invalid token');
      }

      return payload;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Invalid token');
    }
  }

  async toAuthenticatedUser(payload: JwtPayload): Promise<AuthenticatedUser> {
    const session = await this.sessionRepository.getById(payload.sessionId);
    if (!session || session.deletedAt || session.revokedAt || session.userId !== payload.sub) {
      throw new UnauthorizedException('Invalid token');
    }
    if (this.isExpired(session)) {
      throw new UnauthorizedException('Session expired');
    }

    const user = await this.userRepository.getById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('Invalid token');
    }
    return { user, sessionId: payload.sessionId };
  }

  async authenticateWithAccessToken(token: string): Promise<AuthenticatedUser> {
    const payload = await this.verifyAccessToken(token);
    return this.toAuthenticatedUser(payload);
  }
}
