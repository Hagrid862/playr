import type { AuthenticatedUser } from '@/common/types/auth.types';
import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuardForSearch extends AuthGuard('jwt') {
  handleRequest<TUser = AuthenticatedUser | null>(err: unknown, user: TUser): TUser {
    // If there's an error or no user, just return null (Guest mode)
    // The controller will still proceed, but the userId will be null.
    if (err || !user) {
      // Passport's signature returns TUser, so a guest needs the cast.
      return null as TUser;
    }
    return user;
  }
}
