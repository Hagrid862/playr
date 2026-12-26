import type { LibraryTrackListSortBy, LibraryTrackListSortOrder } from '@repo/contracts';
import type { Prisma } from '@repo/db';

/** The sorts Prisma can express itself. */
export type PrismaTrackSortBy = Extract<
  LibraryTrackListSortBy,
  'addedAt' | 'duration' | 'trackNumber' | 'diskNumber'
>;

const tieBreaker: Prisma.LibraryTrackOrderByWithRelationInput = {
  track: { id: 'asc' },
};

/**
 * Maps API sort params to Prisma `orderBy` for `libraryTrack.findMany`.
 * Sorts by a name or by year are not here: they need the repository's raw SQL.
 * Legacy (no sort): `trackNumber` ascending with stable `track.id` tie-breaker.
 */
export function buildGetLibraryTracksOrderBy(
  sortBy: PrismaTrackSortBy | undefined,
  sortOrder: LibraryTrackListSortOrder | undefined,
): Prisma.LibraryTrackOrderByWithRelationInput | Prisma.LibraryTrackOrderByWithRelationInput[] {
  if (!sortBy || !sortOrder) {
    return [{ track: { trackNumber: 'asc' } }, tieBreaker];
  }

  const dir = sortOrder;
  let primary: Prisma.LibraryTrackOrderByWithRelationInput;

  switch (sortBy) {
    case 'duration':
      primary = { track: { duration: dir } };
      break;
    case 'trackNumber':
      primary = { track: { trackNumber: dir } };
      break;
    case 'diskNumber':
      primary = { track: { diskNumber: dir } };
      break;
    case 'addedAt':
      primary = { createdAt: dir };
      break;
  }

  return [primary, tieBreaker];
}
