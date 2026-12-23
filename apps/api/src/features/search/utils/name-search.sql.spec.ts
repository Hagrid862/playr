import { describe, expect, it } from 'vitest';
import { buildSearchOrderBy, createNameSearch, foldSearchText } from './name-search.sql';

describe('foldSearchText', () => {
  it('replaces Polish letters in both cases and leaves other text alone', () => {
    expect(foldSearchText('Zażółć gęślą jaźń ŁÓDŹ Björk 100%')).toBe(
      'Zazolc gesla jazn LODZ Björk 100%',
    );
  });

  it('composes decomposed characters before replacing them', () => {
    expect(foldSearchText('Gęś'.normalize('NFD'))).toBe('Ges');
  });
});

describe('createNameSearch', () => {
  it('binds a folded query and keeps ILIKE wildcards literal', () => {
    const condition = createNameSearch('Łąka 100%_\\').matches('a.name');

    expect(condition.values).toContain('Laka 100%_\\');
    expect(condition.values).toContain('%Laka 100\\%\\_\\\\%');
  });
});

describe('buildSearchOrderBy', () => {
  it('orders by relevance, preferring the exact spelling, by default', () => {
    expect(buildSearchOrderBy(undefined)).toBe('score DESC, "exactScore" DESC, name ASC, id ASC');
  });

  it('adds a stable tie-breaker to every explicit order', () => {
    expect(buildSearchOrderBy({ field: 'duration', direction: 'asc' })).toBe(
      'duration ASC, name ASC, id ASC',
    );
    expect(buildSearchOrderBy({ field: 'releaseDate', direction: 'desc' })).toBe(
      '"releaseDate" DESC NULLS LAST, name ASC, id ASC',
    );
  });
});
