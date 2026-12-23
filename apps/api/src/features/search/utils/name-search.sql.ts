import type { SearchQuery } from '@repo/contracts';
import { Prisma } from '@repo/db';
import { FUZZY_SEARCH_SIMILARITY } from '@/features/search/constants/search.constants';

const POLISH_LETTERS = 'ĄĆĘŁŃÓŚŹŻąćęłńóśźż';
const PLAIN_LETTERS = 'ACELNOSZZacelnoszz';

export type SearchableColumn = 'a.name' | 'al.name' | 't.title' | 'p.name' | 'g.name';

/** Query-side twin of the SQL folding below, so that both sides compare the same text. */
export function foldSearchText(value: string): string {
  return Array.from(value.normalize('NFC'), (letter) => {
    const index = POLISH_LETTERS.indexOf(letter);
    return index === -1 ? letter : PLAIN_LETTERS[index];
  }).join('');
}

/**
 * SQL fragments for matching a name against a query, ignoring Polish diacritics.
 * `exactScore` still sees them, so "Sąd" ranks above "Sad" for the query "Sąd".
 */
export function createNameSearch(query: string) {
  const exactQuery = query.normalize('NFC');
  const foldedQuery = foldSearchText(query);
  // `%`, `_` and `\` typed by the user are text to find, not ILIKE wildcards.
  const pattern = `%${foldedQuery.replace(/[\\%_]/g, '\\$&')}%`;

  const composed = (column: SearchableColumn) => Prisma.raw(`normalize(${column}, NFC)`);
  const folded = (column: SearchableColumn) =>
    Prisma.raw(`translate(normalize(${column}, NFC), '${POLISH_LETTERS}', '${PLAIN_LETTERS}')`);

  return {
    matches: (column: SearchableColumn) =>
      Prisma.sql`(similarity(${folded(column)}, ${foldedQuery}) > ${FUZZY_SEARCH_SIMILARITY} OR ${folded(column)} ILIKE ${pattern})`,
    /** Matching with pg_trgm's own threshold, which the playlist suggestions use. */
    matchesByOperator: (column: SearchableColumn) =>
      Prisma.sql`(${folded(column)} % ${foldedQuery} OR ${folded(column)} ILIKE ${pattern})`,
    score: (column: SearchableColumn) => Prisma.sql`similarity(${folded(column)}, ${foldedQuery})`,
    exactScore: (column: SearchableColumn) =>
      Prisma.sql`similarity(${composed(column)}, ${exactQuery})`,
  };
}

/** `name` and `id` break ties, so that LIMIT/OFFSET pages neither repeat nor skip results. */
export function buildSearchOrderBy(orderBy: SearchQuery['orderBy']): string {
  const direction = orderBy?.direction === 'asc' ? 'ASC' : 'DESC';
  const byField = {
    relevance: `score ${direction}, "exactScore" ${direction}`,
    name: `name ${direction}`,
    createdAt: `"createdAt" ${direction}`,
    releaseDate: `"releaseDate" ${direction} NULLS LAST`,
    duration: `duration ${direction}`,
    listenedCount: `"listenedCount" ${direction}`,
  };

  const primary = byField[orderBy?.field ?? 'relevance'] ?? byField.relevance;
  return `${primary}, name ASC, id ASC`;
}
