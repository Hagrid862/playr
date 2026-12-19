/**
 * Shared cookie options for refresh token.
 * Must be consistent between set (interceptor) and clear (logout) for cookies to work correctly.
 *
 * maxAge is NOT defined here: it is derived from JWT_REFRESH_EXPIRES_IN (see
 * `getRefreshTokenCookieOptions`) so token, session and cookie lifetimes share one source.
 */
export const REFRESH_TOKEN_COOKIE_NAME = 'refreshToken';

export const REFRESH_TOKEN_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
};

export function getRefreshTokenCookieOptions(refreshTtlMs: number) {
  return { ...REFRESH_TOKEN_COOKIE_OPTIONS, maxAge: refreshTtlMs };
}
