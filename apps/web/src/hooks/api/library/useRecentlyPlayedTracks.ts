import type { ZodTrack } from '@repo/contracts';
import { useEffect, useMemo } from 'react';
import { useListenHistoryInfinite } from './useListenHistoryInfinite';

export const RECENTLY_PLAYED_TRACK_LIMIT = 12;
/** Listen history has one row per listen, so a page of rows can hold few distinct tracks. */
export const RECENTLY_PLAYED_PAGE_LIMIT = 50;
/** Hard ceiling so a history made of a few tracks cannot page through the whole history. */
export const RECENTLY_PLAYED_MAX_PAGES = 5;

export function uniqueRecentTracks(
  items: ReadonlyArray<{ track: ZodTrack }>,
  max: number,
): ZodTrack[] {
  const seen = new Set<string>();
  const tracks: ZodTrack[] = [];
  for (const { track } of items) {
    if (!track || seen.has(track.id)) continue;
    seen.add(track.id);
    tracks.push(track);
    if (tracks.length === max) break;
  }
  return tracks;
}

/**
 * Newest-first unique tracks from the listen history. Pages are only fetched while fewer than
 * RECENTLY_PLAYED_TRACK_LIMIT unique tracks are known, up to RECENTLY_PLAYED_MAX_PAGES pages.
 */
export function useRecentlyPlayedTracks({ enabled }: { enabled: boolean }) {
  const { data, isLoading, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage, refetch } =
    useListenHistoryInfinite({ limit: RECENTLY_PLAYED_PAGE_LIMIT, enabled });

  const pageCount = data?.pages.length ?? 0;
  const tracks = useMemo(
    () =>
      uniqueRecentTracks(
        data?.pages.flatMap((page) => page.data?.items ?? []) ?? [],
        RECENTLY_PLAYED_TRACK_LIMIT,
      ),
    [data],
  );

  const needsMoreTracks = tracks.length < RECENTLY_PLAYED_TRACK_LIMIT;
  // Wait for any fetch, not only a next-page one: fetchNextPage() cancels an in-flight refetch.
  useEffect(() => {
    if (!enabled || pageCount === 0 || pageCount >= RECENTLY_PLAYED_MAX_PAGES) return;
    if (!needsMoreTracks || !hasNextPage || isFetching || isFetchNextPageError) return;
    void fetchNextPage();
  }, [
    enabled,
    pageCount,
    needsMoreTracks,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    fetchNextPage,
  ]);

  return { tracks, isLoading, refetch };
}
