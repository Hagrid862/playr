import type { LibraryListSort, LibraryListSortOrder } from '@repo/contracts';

/**
 * `orderBy` for the library's artist and album rows sorted by date added. It is applied before
 * pagination, with a stable tie-breaker so pages do not overlap. Without a requested sort the rows
 * keep the order they were added in.
 */
export function buildLibraryListOrderBy({ sortOrder }: LibraryListSort<'addedAt'>) {
  const direction: LibraryListSortOrder = sortOrder ?? 'asc';
  return [{ createdAt: direction }, { id: 'asc' as const }];
}
