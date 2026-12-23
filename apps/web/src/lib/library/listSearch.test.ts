import { describe, expect, it } from 'vitest';
import {
  validateAlbumsSearch,
  validateArtistsSearch,
  validateSongsSearch,
  withSort,
  type AlbumsListSearch,
} from './listSearch';

describe('library list search', () => {
  it('keeps a valid sort and filters', () => {
    expect(
      validateAlbumsSearch({ sort: 'year', order: 'asc', genre: 'g', artist: 'a', other: 1 }),
    ).toEqual({ sort: 'year', order: 'asc', genre: 'g', artist: 'a' });
  });

  it('drops what a stale or hand-written URL gets wrong', () => {
    expect(validateAlbumsSearch({ sort: 'duration', order: 'asc', genre: 5, artist: '' })).toEqual(
      {},
    );
    expect(validateArtistsSearch({ sort: 'year', artist: 'a' })).toEqual({});
  });

  it('overrides rejected values when the router merges it over the raw search', () => {
    const raw = { sort: 'bogus', order: 'asc', genre: 123 };
    const merged: Record<string, unknown> = { ...raw, ...validateAlbumsSearch(raw) };
    expect(Object.values(merged).filter((value) => value !== undefined)).toEqual([]);
  });

  it('fills in the direction a field starts in', () => {
    expect(validateSongsSearch({ sort: 'year' })).toEqual({ sort: 'year', order: 'desc' });
    expect(validateSongsSearch({ sort: 'title', order: 'up' })).toEqual({
      sort: 'title',
      order: 'asc',
    });
  });

  it('leaves the default sort out of the URL', () => {
    const search: AlbumsListSearch = { sort: 'name', order: 'asc', genre: 'g' };

    expect(withSort(search, 'addedAt', 'desc', 'addedAt')).toEqual({
      sort: undefined,
      order: undefined,
      genre: 'g',
    });
    expect(withSort(search, 'addedAt', 'asc', 'addedAt')).toEqual({
      sort: 'addedAt',
      order: 'asc',
      genre: 'g',
    });
  });
});
