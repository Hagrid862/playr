let cookieRequests = Promise.resolve<unknown>(undefined);

/** Serialize requests that can rotate or replace the refresh cookie. */
export async function withSessionCookieLock<T>(send: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('playr-auth-refresh', send);
  }

  const request = cookieRequests.then(send);
  cookieRequests = request.catch(() => {});
  return request;
}

export async function requestTokenRefresh(
  baseUrl: string,
  session: AbortSignal,
): Promise<Response> {
  return withSessionCookieLock(() => {
    session.throwIfAborted();
    // Let the browser receive the rotated cookie even if the page reloads during refresh.
    return fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
    });
  });
}
