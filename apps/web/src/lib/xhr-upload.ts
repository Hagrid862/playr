/** Percent of the request body sent so far, or null when the browser cannot measure it. */
export type UploadProgressHandler = (percent: number | null) => void;

/** Statuses for which `new Response` accepts no body. */
const BODYLESS_STATUSES = [204, 205, 304];

/**
 * `fetch` for requests whose upload has to be measured: it cannot report how much of the body
 * was sent, `XMLHttpRequest` can. Resolves with a regular `Response`.
 */
export function fetchWithUploadProgress(
  url: string,
  init: RequestInit,
  onProgress: UploadProgressHandler,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    // An aborted signal fires no event: without this the request would still be sent.
    if (init.signal?.aborted) {
      reject(new DOMException('The upload was aborted', 'AbortError'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open(init.method ?? 'POST', url);
    xhr.withCredentials = init.credentials === 'include';
    new Headers(init.headers).forEach((value, name) => xhr.setRequestHeader(name, value));

    xhr.upload.onprogress = (event) => {
      onProgress(
        event.lengthComputable && event.total > 0
          ? Math.min(100, Math.floor((event.loaded / event.total) * 100))
          : null,
      );
    };
    xhr.onload = () => {
      resolve(
        new Response(BODYLESS_STATUSES.includes(xhr.status) ? null : xhr.responseText, {
          status: xhr.status,
          statusText: xhr.statusText,
          headers: {
            'Content-Type': xhr.getResponseHeader('Content-Type') ?? 'application/json',
          },
        }),
      );
    };
    // Same error types as `fetch`, so callers do not need to tell the two apart.
    xhr.onerror = () => reject(new TypeError('Failed to fetch'));
    xhr.onabort = () => reject(new DOMException('The upload was aborted', 'AbortError'));
    init.signal?.addEventListener('abort', () => xhr.abort());

    xhr.send(init.body as XMLHttpRequestBodyInit);
  });
}
