import { useState } from 'react';

interface ListQuery {
  data: unknown;
  isPending: boolean;
  isPaused: boolean;
  isError: boolean;
  refetch: () => unknown;
}

/**
 * Loading and failure state of one Home list.
 *
 * A paused query (offline) with nothing loaded counts as failed, otherwise its section would
 * silently disappear. Refetching a failed query without data (window focus, reconnect) makes it
 * pending again, so the last settled failure is kept until the query settles anew: the error and the
 * focused "Try again" button stay. Only a retry by the user goes back to loading.
 */
export function useHomeList(query: ListQuery) {
  const [settledFailure, setSettledFailure] = useState(false);
  const isSettled = !query.isPending || query.isPaused;
  const failedNow = !query.data && (query.isError || query.isPaused);
  if (isSettled && failedNow !== settledFailure) setSettledFailure(failedNow);
  const hasFailed = isSettled ? failedNow : settledFailure;

  return {
    hasFailed,
    isLoading: query.isPending && !hasFailed,
    retry: () => {
      setSettledFailure(false);
      void query.refetch();
    },
  };
}
