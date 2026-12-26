import { ApiError } from '@/lib/api-error';

/**
 * How often a failed query is asked again. An expired session and a missing
 * resource give the same answer every time, so they are reported at once.
 */
export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  if (error.name === 'AbortError') return false;
  if (error instanceof ApiError && (error.status === 401 || error.status === 404)) return false;
  return failureCount < 3;
}
