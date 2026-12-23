import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWithUploadProgress } from './xhr-upload';

class FakeXhr {
  static last: FakeXhr;
  upload: { onprogress?: (event: Partial<ProgressEvent>) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  withCredentials = false;
  status = 200;
  statusText = 'OK';
  responseText = '{"ok":true}';
  headers: Record<string, string> = {};
  open = vi.fn();
  send = vi.fn();
  abort = vi.fn(() => this.onabort?.());
  setRequestHeader = (name: string, value: string) => {
    this.headers[name] = value;
  };
  getResponseHeader = () => 'application/json';

  constructor() {
    FakeXhr.last = this;
  }
}

describe('fetchWithUploadProgress', () => {
  beforeEach(() => vi.stubGlobal('XMLHttpRequest', FakeXhr));
  afterEach(() => vi.unstubAllGlobals());

  const start = (init: RequestInit = {}, onProgress = vi.fn()) => ({
    onProgress,
    response: fetchWithUploadProgress('/upload', { method: 'POST', ...init }, onProgress),
    xhr: FakeXhr.last,
  });

  it('sends the request and resolves with a Response', async () => {
    const body = new FormData();
    const { response, xhr } = start({
      body,
      credentials: 'include',
      headers: { Authorization: 'Bearer token' },
    });
    xhr.onload?.();

    expect(xhr.open).toHaveBeenCalledWith('POST', '/upload');
    expect(xhr.withCredentials).toBe(true);
    expect(xhr.headers.authorization).toBe('Bearer token');
    expect(xhr.send).toHaveBeenCalledWith(body);
    await expect((await response).json()).resolves.toEqual({ ok: true });
  });

  it('reports a percentage only when the size is known', () => {
    const { onProgress, xhr } = start();

    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 25, total: 100 });
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 50, total: 0 });

    expect(onProgress.mock.calls).toEqual([[25], [null]]);
  });

  it('keeps error statuses for the caller', async () => {
    const { response, xhr } = start();
    xhr.status = 413;
    xhr.onload?.();

    expect((await response).ok).toBe(false);
  });

  it('handles a response without a body', async () => {
    const { response, xhr } = start();
    xhr.status = 204;
    xhr.onload?.();

    expect((await response).status).toBe(204);
  });

  it('rejects like fetch on a network failure', async () => {
    const { response, xhr } = start();
    xhr.onerror?.();

    await expect(response).rejects.toThrow('Failed to fetch');
  });

  it('aborts with the signal', async () => {
    const controller = new AbortController();
    const { response } = start({ signal: controller.signal });
    controller.abort();

    await expect(response).rejects.toThrow('The upload was aborted');
  });
});
