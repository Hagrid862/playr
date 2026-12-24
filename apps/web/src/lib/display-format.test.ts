import { describe, expect, it } from 'vitest';
import { artistKindLabel, formatLoadedOfTotal, pluralize } from './display-format';

describe('pluralize', () => {
  it('uses the singular only for one', () => {
    expect(pluralize(1, 'album')).toBe('1 album');
    expect(pluralize(0, 'album')).toBe('0 albums');
    expect(pluralize(2, 'album')).toBe('2 albums');
  });
});

describe('formatLoadedOfTotal', () => {
  it('agrees with the total', () => {
    expect(formatLoadedOfTotal(1, 1, 'song')).toBe('1 song');
    expect(formatLoadedOfTotal(1, undefined, 'genre')).toBe('1 genre');
    expect(formatLoadedOfTotal(50, 120, 'song')).toBe('50 of 120 songs');
  });
});

describe('artistKindLabel', () => {
  it('names the two kinds of artist', () => {
    expect(artistKindLabel({ isCommunity: true })).toBe('Community Artist');
    expect(artistKindLabel({ isCommunity: false })).toBe('Private Artist');
    expect(artistKindLabel(undefined)).toBe('Private Artist');
  });
});
