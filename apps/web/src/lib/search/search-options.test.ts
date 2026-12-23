import { describe, expect, it } from 'vitest';
import { countActiveFilters, defaultSortDirection } from './search-options';

describe('defaultSortDirection', () => {
  it('starts names at A and the rest from the top', () => {
    expect(defaultSortDirection('name')).toBe('asc');
    expect(defaultSortDirection('relevance')).toBe('desc');
    expect(defaultSortDirection('createdAt')).toBe('desc');
  });
});

describe('countActiveFilters', () => {
  it('ignores the search scope and cleared values', () => {
    expect(countActiveFilters(undefined)).toBe(0);
    expect(
      countActiveFilters({
        visibility: 'private',
        artist: { verified: undefined },
        track: { durationTo: 1200 },
      }),
    ).toBe(0);
  });

  it('counts each category and filter once', () => {
    expect(
      countActiveFilters({
        categories: ['album', 'track'],
        artist: { verified: true },
        album: { verified: true, type: 'ep' },
        track: { verified: true, explicit: false, durationTo: 300 },
      }),
    ).toBe(6);
  });
});
