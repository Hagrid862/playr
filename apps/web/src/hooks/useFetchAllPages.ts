import { useEffect } from 'react';

/** Loads the rest of an infinite query, for lists that have to be whole (pickers, "play all"). */
export function useFetchAllPages({
  hasNextPage,
  isFetchingNextPage,
  isError,
  fetchNextPage,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  /** A failed page is not asked for again in a loop. */
  isError: boolean;
  fetchNextPage: () => unknown;
}) {
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isError, fetchNextPage]);
}
