import type { SearchFilters, SearchOrderByDirection, SearchOrderByField } from '@repo/contracts';

export const SEARCH_SORT_OPTIONS: readonly { value: SearchOrderByField; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'name', label: 'Name' },
  { value: 'createdAt', label: 'Date Added' },
  { value: 'releaseDate', label: 'Release Date' },
  { value: 'duration', label: 'Duration' },
  { value: 'listenedCount', label: 'Listened' },
];

/** Names read from A to Z; everything else starts with the most relevant, newest or largest. */
export function defaultSortDirection(field: SearchOrderByField): SearchOrderByDirection {
  return field === 'name' ? 'asc' : 'desc';
}

/** Longest track duration the filter slider offers, which also means "no limit". */
export const MAX_DURATION_FILTER_SECONDS = 1200;

/** How many filters (categories included) narrow the results right now. */
export function countActiveFilters(filters: SearchFilters | undefined): number {
  if (!filters) return 0;
  const durationTo = filters.track?.durationTo;
  return [
    ...(filters.categories ?? []),
    filters.artist?.verified || filters.album?.verified || filters.track?.verified,
    filters.track?.explicit !== undefined,
    durationTo !== undefined && durationTo < MAX_DURATION_FILTER_SECONDS,
    filters.album?.type,
  ].filter(Boolean).length;
}
