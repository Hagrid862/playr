import { AuthenticatedUser } from '@/common/types/auth.types';
import { JwtPayload } from '@/common/types/jwt.types';
import { UserRepository } from '@/shared/repositories/user.repository';
import { parseDurationMs } from '@/common/utils/duration.util';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RefreshToken } from '@repo/db';
import { createHash, randomUUID } from 'crypto';
import { RefreshTokenRepository } from '../../../shared/repositories/refresh-token.repository';
import { SessionRepository } from '../../../shared/repositories/session.repository';
import { UnitOfWorkService } from '../../../shared/services/unit-of-work.service';

export type AuthTokens = { accessToken: string; refreshToken: string };

/** How many rotations a reused token may be behind the current one, all within the grace window. */
const MAX_SUCCESSOR_HOPS = 5;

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

  private signAccessToken(userId: string, username: string, sessionId: string): Promise<string> {
    return this.jwtService.signAsync(
      { sub: userId, username, sessionId },
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.getOrThrow<string>('JWT_ACCESS_EXPIRES_IN') as never, // Using never to bypass legacy check, or better:
      },
    );
  }

  private signRefreshToken(
    userId: string,
    sessionId: string,
    jwtid: string,
    issuedAt?: Date,
  ): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: userId,
        sessionId,
        ...(issuedAt && { iat: Math.floor(issuedAt.getTime() / 1000) }),
      },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.config.getOrThrow<string>('JWT_REFRESH_EXPIRES_IN') as never,
        // `iat` has one-second resolution: without a unique id, two tokens issued for the same
        // session within a second are identical and collide on the unique token column.
        jwtid,
      },
    );
  }

  /**
   * The successor of a rotated token is derived, not random: the same predecessor and rotation
   * time always give the same JWT. This lets the grace window hand out the successor again while
   * only its digest is stored. It cannot be forged without the refresh secret.
   */
  private signSuccessorToken(
    userId: string,
    sessionId: string,
    replacedTokenHash: string,
    rotatedAt: Date,
  ): Promise<string> {
    const jwtid = createHash('sha256').update(`successor:${replacedTokenHash}`).digest('hex');
    return this.signRefreshToken(userId, sessionId, jwtid, rotatedAt);
  }

  private async storeRefreshToken(sessionId: string, refreshToken: string): Promise<void> {
    await this.refreshTokenRepository.create({
      token: TokenService.hashRefreshToken(refreshToken),
      session: { connect: { id: sessionId } },
    });
  }

  /** Opens a new session and issues its first token pair. */
  async generateAuthTokens(userId: string, username: string): Promise<AuthTokens> {
    return this.unitOfWork.runInTransaction(async () => {
      // Absolute session lifetime, from the same setting as the refresh JWT and the cookie.
      const ttlMs = parseDurationMs(this.config.getOrThrow<string>('JWT_REFRESH_EXPIRES_IN'));
      const session = await this.sessionRepository.create({
        user: { connect: { id: userId } },
        expiresAt: new Date(Date.now() + ttlMs),
      });

      const [accessToken, refreshToken] = await Promise.all([
        this.signAccessToken(userId, username, session.id),
        this.signRefreshToken(userId, session.id, randomUUID()),
      ]);
      await this.storeRefreshToken(session.id, refreshToken);

      return { accessToken, refreshToken };
    });
  }

  /**
   * Replaces an active refresh token with its successor.
   * @returns The new pair, or null when the token is no longer active (another request won).
   */
  async rotateRefreshToken(
    userId: string,
    username: string,
    sessionId: string,
    refreshToken: string,
  ): Promise<AuthTokens | null> {
    const tokenHash = TokenService.hashRefreshToken(refreshToken);
    const rotatedAt = new Date();
    const [accessToken, successor] = await Promise.all([
      this.signAccessToken(userId, username, sessionId),
      this.signSuccessorToken(userId, sessionId, tokenHash, rotatedAt),
    ]);

    return this.unitOfWork.runInTransaction(async () => {
      // Conditional write: a concurrent rotation waits on the row lock and then matches nothing,
      // so one token never gets two successors.
      if (!(await this.refreshTokenRepository.revokeActiveByToken(tokenHash, rotatedAt))) {
        return null;
      }
      await this.storeRefreshToken(sessionId, successor);
      return { accessToken, refreshToken: successor };
    });
  }

  /**
   * Grace window for a token that was just rotated (two tabs, a lost response): returns the
   * session's current refresh token without rotating again or extending anything.
   * @returns Null when the reuse must be treated as a breach: window disabled or passed, the
   * token was revoked rather than rotated, or the session is no longer valid.
   */
  async reissueRotatedTokens(
    userId: string,
    sessionId: string,
    refreshToken: string,
  ): Promise<AuthTokens | null> {
    const graceMs = this.config.getOrThrow<number>('REFRESH_TOKEN_REUSE_GRACE_SECONDS') * 1000;
    if (graceMs <= 0) return null;

    let record = await this.refreshTokenRepository.getByToken(
      TokenService.hashRefreshToken(refreshToken),
    );
    if (!record?.revokedAt || Date.now() - record.revokedAt.getTime() > graceMs) return null;

    // Logout, password recovery and breach detection all revoke the session.
    const session = await this.sessionRepository.getById(sessionId);
    if (!session || session.revokedAt || session.userId !== userId || this.isExpired(session)) {
      return null;
    }

    const user = await this.userRepository.getById(userId);
    if (!user) return null;

    // A successor row exists only if the token was rotated. Follow it to the live one.
    for (let hop = 0; hop < MAX_SUCCESSOR_HOPS && record.revokedAt; hop++) {
      const successor: string = await this.signSuccessorToken(
        userId,
        sessionId,
        record.token,
        record.revokedAt,
      );
      const next: RefreshToken | null = await this.refreshTokenRepository.getByToken(
        TokenService.hashRefreshToken(successor),
      );
      if (!next) return null;
      if (!next.revokedAt) {
        const accessToken = await this.signAccessToken(userId, user.username, sessionId);
        return { accessToken, refreshToken: successor };
      }
      record = next;
    }
    return null;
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

  async toAuthenticatedUser(
    payload: Pick<JwtPayload, 'sub' | 'sessionId'>,
  ): Promise<AuthenticatedUser> {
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

  /**
   * The session a refresh token was issued for, whether it is still active or already rotated or
   * revoked. Only good enough to end that session, never to extend it.
   */
  async findSessionIdByRefreshToken(token: string): Promise<string | null> {
    const secret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    try {
      await this.jwtService.verifyAsync(token, { secret });
    } catch {
      return null;
    }
    const record = await this.refreshTokenRepository.getByToken(
      TokenService.hashRefreshToken(token),
    );
    return record?.sessionId ?? null;
  }
}
