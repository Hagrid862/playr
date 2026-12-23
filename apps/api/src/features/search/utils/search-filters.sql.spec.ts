import type { SearchQuery } from '@repo/contracts';
import type { Prisma } from '@repo/db';
import { applySearchFilters } from './search-filters.sql';

const clauses = (filters: SearchQuery['filters']) => {
  const conditions: Record<'artist' | 'album' | 'track' | 'playlist', Prisma.Sql[]> = {
    artist: [],
    album: [],
    track: [],
    playlist: [],
  };
  applySearchFilters(filters, conditions);
  const text = (list: Prisma.Sql[]) => list.map((clause) => [clause.sql, ...clause.values]);
  return {
    artist: text(conditions.artist),
    album: text(conditions.album),
    track: text(conditions.track),
    playlist: text(conditions.playlist),
  };
};

describe('applySearchFilters', () => {
  it('adds nothing without filters', () => {
    expect(clauses(undefined)).toEqual({ artist: [], album: [], track: [], playlist: [] });
  });

  it.each([
    ['public', 'true'],
    ['private', 'false'],
  ] as const)('limits every entity to %s rows', (visibility, isPublic) => {
    const result = clauses({ visibility });

    expect(result.artist).toEqual([['a.visibility = ?::"Visibility"', visibility]]);
    expect(result.album).toEqual([['al.visibility = ?::"Visibility"', visibility]]);
    expect(result.track).toEqual([['t.visibility = ?::"Visibility"', visibility]]);
    expect(result.playlist).toEqual([[`p."isPublic" = ${isPublic}`]]);
  });

  it.each([{ artist: { verified: true } }, { album: { verified: true } }])(
    'limits albums and tracks to verified artists for %o',
    (filters) => {
      const result = clauses(filters);

      // Implicit relations: A is the first model by name, so Album, Artist, then Track.
      expect(result.album[0]?.[0]).toContain('rel."B" = art.id WHERE rel."A" = al.id');
      expect(result.track[0]?.[0]).toContain('rel."A" = art.id WHERE rel."B" = t.id');
    },
  );

  it('passes album, track, artist and playlist values as parameters', () => {
    const result = clauses({
      artist: { isCommunity: false },
      album: { type: 'ep', releaseDateFrom: '2020-01-01', releaseDateTo: '2021-01-01' },
      track: { explicit: false, durationFrom: 0, durationTo: 90, minListenedCount: 0 },
      playlist: { isPublic: false, isCollaborative: true },
    });

    expect(result.artist).toEqual([['a."isCommunity" = ?', false]]);
    expect(result.album).toEqual([
      ['al.type = ?::"AlbumType"', 'ep'],
      ['al."releaseDate" >= ?', new Date('2020-01-01')],
      ['al."releaseDate" <= ?', new Date('2021-01-01')],
    ]);
    expect(result.track).toEqual([
      ['t.explicit = ?', false],
      ['t.duration >= ?', 0],
      ['t.duration <= ?', 90],
      ['t."listenedCount" >= ?', 0],
    ]);
    expect(result.playlist).toEqual([
      ['p."isPublic" = ?', false],
      ['p."isCollaborative" = ?', true],
    ]);
  });
});
