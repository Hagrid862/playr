import type { LibraryListSortOrder } from '@repo/contracts';
import { Prisma } from '@repo/db';

/**
 * The database's default collation compares code points in the Alpine images, which puts `Łona`
 * after `Zeus` and every lowercase name after the capitals. Names are sorted the Polish way instead;
 * it matches the usual alphabetical order for names without Polish letters.
 */
export const NAME_COLLATION = Prisma.raw('COLLATE "pl-x-icu"');

/** Rows without the sorted value go last in both directions. */
export function sqlDirection(sortOrder: LibraryListSortOrder) {
  return sortOrder === 'desc' ? Prisma.sql`DESC NULLS LAST` : Prisma.sql`ASC NULLS LAST`;
}
