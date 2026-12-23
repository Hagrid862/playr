import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestTokenRefresh } from './refresh-request';

describe('requestTokenRefresh', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the cookie with a request that survives page unload', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    await requestTokenRefresh('http://api', new AbortController().signal);

    expect(fetchMock).toHaveBeenCalledWith('http://api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
    });
  });

  it('runs under the shared Web Lock when available', async () => {
    const request = vi.fn((_name: string, run: () => Promise<unknown>) => run());
    vi.stubGlobal('navigator', { locks: { request } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));

    await requestTokenRefresh('http://api', new AbortController().signal);

    expect(request).toHaveBeenCalledWith('playr-auth-refresh', expect.any(Function));
  });
});
