import type { SearchResultItem } from '@repo/contracts';

/** Lowest similarity score at which a partial name match is worth singling out. */
const BEST_MATCH_MIN_SCORE = 0.65;

/** Which kind of result wins when several carry exactly the searched name. */
const TYPE_PRIORITY: Record<SearchResultItem['type'], number> = {
  artist: 0,
  album: 1,
  playlist: 2,
  track: 3,
  genre: 4,
};

function normalizeName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The one result that is clearly what was searched for, or null when there is none.
 *
 * The similarity score alone is not enough for names that look alike: it ignores word order and
 * repetition ("Love Love" scores like "Love"), and the list may be sorted by something else.
 * So an exact name wins first, then a single highest score. Two results that cannot be told
 * apart (same name and kind, or different names with the same top score) get no highlight.
 */
export function pickBestMatch(results: SearchResultItem[], query: string): SearchResultItem | null {
  const wanted = normalizeName(query);
  const exact = wanted ? results.filter((result) => normalizeName(result.name) === wanted) : [];

  if (exact.length > 0) {
    const [first, second] = [...exact].sort(
      (a, b) => TYPE_PRIORITY[a.type] - TYPE_PRIORITY[b.type],
    );
    return first && first.type !== second?.type ? first : null;
  }

  const topScore = Math.max(...results.map((result) => result.score));
  if (!(topScore >= BEST_MATCH_MIN_SCORE)) return null;

  const top = results.filter((result) => result.score === topScore);
  return top.length === 1 ? (top[0] ?? null) : null;
}
