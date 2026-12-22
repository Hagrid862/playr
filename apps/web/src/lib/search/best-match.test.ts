import type { SearchResultItem } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { pickBestMatch } from './best-match';

function result(
  id: string,
  name: string,
  score: number,
  type: SearchResultItem['type'] = 'album',
): SearchResultItem {
  return { id, name, score, type, visibility: 'private', authors: [] } as SearchResultItem;
}

const pick = (results: SearchResultItem[], query: string) =>
  pickBestMatch(results, query)?.id ?? null;

describe('pickBestMatch', () => {
  it('returns nothing for an empty list', () => {
    expect(pick([], 'abbey')).toBeNull();
  });

  it('prefers the exact name over a lookalike with the same trigram score', () => {
    // pg_trgm scores repeated or reordered words like the original.
    const results = [result('repeated', 'Love Love', 1), result('exact', 'Love', 1)];

    expect(pick(results, 'love')).toBe('exact');
  });

  it('ignores case, accents and extra spaces when comparing names', () => {
    const results = [result('other', 'Halo Live', 0.7), result('exact', 'Beyoncé  Halo', 0.5)];

    expect(pick(results, ' beyonce halo ')).toBe('exact');
  });

  it('picks the highest score even when the list is sorted differently', () => {
    const results = [
      result('first', 'Abbey Road Anthology', 0.66),
      result('best', 'Abbey Roads', 0.79),
    ];

    expect(pick(results, 'abbey road')).toBe('best');
  });

  it('does not single out one of two different names with the same score', () => {
    const results = [
      result('live', 'Abbey Road Live', 0.69),
      result('demo', 'Abbey Road Demo', 0.69),
    ];

    expect(pick(results, 'abbey road')).toBeNull();
  });

  it('does not single out one of two items with the same name and kind', () => {
    const results = [result('a', 'Greatest Hits', 1), result('b', 'Greatest Hits', 1)];

    expect(pick(results, 'greatest hits')).toBeNull();
  });

  it('puts the artist first when an artist and a song share the name', () => {
    const results = [result('song', 'Queen', 1, 'track'), result('band', 'Queen', 1, 'artist')];

    expect(pick(results, 'queen')).toBe('band');
  });

  it('highlights nothing below the score threshold', () => {
    expect(pick([result('weak', 'Lover', 0.57)], 'love')).toBeNull();
  });

  it('works without a query, from the score alone', () => {
    expect(pick([result('a', 'Abbey Road', 0.9)], '')).toBe('a');
  });
});
