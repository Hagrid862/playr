import { TokenService } from '@/features/auth/services/token.service';
import type { AuthenticatedUser } from '@/common/types/auth.types';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';

/**
 * The access token is verified once, by the handshake middleware of the gateway. It outlives no
 * connection, so each message checks the session it was issued for: a revoked or expired session
 * is refused, a short-lived token running out is not.
 */
@Injectable()
export class WsJwtGuard implements CanActivate {
  private readonly logger = new Logger(WsJwtGuard.name);

  constructor(private readonly tokenService: TokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const client: Socket = context.switchToWs().getClient();
    const authenticated: AuthenticatedUser | undefined = client.data.user;

    if (!authenticated?.user.id || !authenticated.sessionId) {
      throw new WsException('Unauthorized: Not authenticated');
    }

    try {
      client.data.user = await this.tokenService.toAuthenticatedUser({
        sub: authenticated.user.id,
        sessionId: authenticated.sessionId,
      });
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw new WsException(`Unauthorized: ${error.message}`);
      }
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`WsJwtGuard: unexpected error — ${err.message}`, err.stack);
      throw new WsException('Internal server error');
    }
  }
}
