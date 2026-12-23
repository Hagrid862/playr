import type { LibraryListSort } from '@repo/contracts';

/**
 * `orderBy` for the library's artist and album rows. It is applied before pagination, with a
 * stable tie-breaker so pages do not overlap. Without a requested sort the order is left alone.
 */
export function buildLibraryListOrderBy({ sortBy, sortOrder }: LibraryListSort) {
  if (!sortBy || !sortOrder) return undefined;
  return [{ createdAt: sortOrder }, { id: 'asc' as const }];
}
