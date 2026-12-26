import { ApiError } from '@/lib/api-error';
import { describe, expect, it } from 'vitest';
import { shouldRetryQuery } from './query-retry';

describe('shouldRetryQuery', () => {
  it.each([401, 404])('gives up at once on a %s', (status) => {
    expect(shouldRetryQuery(0, new ApiError(status, undefined, {}))).toBe(false);
  });

  it('gives up at once on an aborted request', () => {
    expect(shouldRetryQuery(0, new DOMException('Aborted', 'AbortError'))).toBe(false);
  });

  it('asks up to three more times after any other failure', () => {
    const error = new ApiError(500, 'Server Error', {});

    expect(shouldRetryQuery(2, error)).toBe(true);
    expect(shouldRetryQuery(3, error)).toBe(false);
  });
});
