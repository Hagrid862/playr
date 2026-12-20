/**
 * The single way to call `/auth/refresh`. The server rotates the refresh cookie on every call and
 * treats a second use of the old one as theft (the whole session is revoked), so:
 * - calls are serialised across tabs with the Web Locks API,
 * - `keepalive` lets the request finish, and the new cookie be stored, even if the page is
 *   reloaded or navigated away while it is in flight.
 */
export async function requestTokenRefresh(baseUrl: string): Promise<Response> {
  const send = () =>
    fetch(`${baseUrl}/auth/refresh`, { method: 'POST', credentials: 'include', keepalive: true });

  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('playr-auth-refresh', send);
  }
  return send();
}
