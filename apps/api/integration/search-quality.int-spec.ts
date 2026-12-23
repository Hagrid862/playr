import { createExtendedPrismaClient, Visibility, type ExtendedPrismaClient } from '@repo/db';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SearchSuggestionsService } from '../src/features/search/services/search-suggestions.service';
import { SearchService } from '../src/features/search/services/search.service';
import type { PrismaService } from '../src/shared/services/prisma.service';
import { corpus, searchQualityCases, type SearchQualityCase } from './search-quality.corpus';

// Set PG_TEST_DATABASE_URL to a disposable database with Prisma migrations applied.
// SEARCH_REPORT=1 prints the measured rank of every case. CI runs this against postgres:15-alpine.
const databaseUrl = process.env.PG_TEST_DATABASE_URL;
const prefix = `f7_${randomUUID().replaceAll('-', '').slice(0, 8)}`;

describe.skipIf(!databaseUrl)('Search quality with PostgreSQL', () => {
  let prisma: ExtendedPrismaClient;
  let service: SearchService;
  let userId: string;

  beforeAll(async () => {
    prisma = createExtendedPrismaClient(databaseUrl!);
    service = new SearchService({ extended: prisma } as unknown as PrismaService);

    const user = await prisma.user.create({
      data: {
        username: prefix,
        firstName: 'Search',
        password: 'not-a-real-hash',
        library: { create: {} },
      },
      include: { library: true },
    });
    userId = user.id;
    const library = { connect: { id: user.library!.id } };

    for (const name of corpus.artist) {
      await prisma.libraryArtist.create({
        data: { library, artist: { create: { name, visibility: Visibility.private } } },
      });
    }
    for (const name of corpus.album) {
      await prisma.libraryAlbum.create({
        data: { library, album: { create: { name, visibility: Visibility.private } } },
      });
    }
    const container = await prisma.album.create({
      data: { name: `${prefix} container`, visibility: Visibility.private },
    });
    for (const title of corpus.track) {
      await prisma.libraryTrack.create({
        data: {
          library,
          track: {
            create: {
              title,
              visibility: Visibility.private,
              album: { connect: { id: container.id } },
            },
          },
        },
      });
    }
  });

  afterAll(async () => {
    if (!prisma) return;
    try {
      // Unset when setup failed. Prisma drops an undefined filter and would delete every row.
      if (userId) {
        const owned = { some: { library: { userId } } };
        await prisma.track.deleteMany({ where: { libraryTracks: owned } });
        await prisma.artist.deleteMany({ where: { libraryArtists: owned } });
        await prisma.album.deleteMany({
          where: { OR: [{ libraryAlbums: owned }, { name: `${prefix} container` }] },
        });
        await prisma.user.deleteMany({ where: { id: userId } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  async function search(testCase: Pick<SearchQualityCase, 'category' | 'query'>) {
    const { results } = await service.librarySearch(userId, {
      query: testCase.query,
      page: 1,
      pageSize: 20,
      filters: { visibility: 'private', categories: [testCase.category] },
    });
    return results.map((result) => result.name);
  }

  it('measures the rank of the expected result for every case', async () => {
    const measured: Array<SearchQualityCase & { rank: number | null; top: string | null }> = [];

    for (const testCase of searchQualityCases) {
      const names = await search(testCase);
      const index = names.indexOf(testCase.expected);
      measured.push({ ...testCase, rank: index === -1 ? null : index + 1, top: names[0] ?? null });
    }

    if (process.env.SEARCH_REPORT) {
      console.table(measured, ['group', 'query', 'expected', 'rank', 'top']);
    }

    // Everything else is first. These two are limits of trigram matching that we keep:
    // a transposition in a four letter word shares no useful trigrams, and punctuation
    // is ignored, so "100%" also matches the shorter "100 lat".
    expect(
      measured.filter((row) => row.rank !== 1).map(({ query, rank }) => ({ query, rank })),
    ).toEqual([
      { query: 'Klut', rank: null },
      { query: '100%', rank: 2 },
    ]);
  });

  it('does not treat typed wildcards as "match anything"', async () => {
    await expect(search({ category: 'track', query: '___' })).resolves.toEqual([]);
    await expect(search({ category: 'track', query: '%%%' })).resolves.toEqual([]);
  });

  it('suggests the same diacritic-free matches as the results page', async () => {
    const suggestions = new SearchSuggestionsService({
      extended: prisma,
    } as unknown as PrismaService);

    const { results } = await suggestions.librarySearchSuggestions(userId, 'zrodlo', ['album']);

    expect(results.map((result) => result.name)).toEqual(['Źródło']);
  });

  it('matches without diacritics in the global search and its suggestions too', async () => {
    const owned = await prisma.album.findFirstOrThrow({
      where: { name: 'Źródło', libraryAlbums: { some: { library: { userId } } } },
    });
    await prisma.albumAccess.create({ data: { albumId: owned.id, userId, role: 'owner' } });
    const suggestions = new SearchSuggestionsService({
      extended: prisma,
    } as unknown as PrismaService);

    const results = await service.search(userId, {
      query: 'zrodlo',
      page: 1,
      pageSize: 20,
      filters: { categories: ['album'] },
    });
    const suggested = await suggestions.searchSuggestions('zrodlo', userId);

    expect(results.results.map((result) => result.id)).toContain(owned.id);
    expect(suggested.results.map((result) => result.id)).toContain(owned.id);
  });

  it('pages through equally scored results without repeating or skipping any', async () => {
    const names = ['Echo', 'Echo', 'Echo', 'Echo', 'Echo'];
    for (const name of names) {
      await prisma.libraryArtist.create({
        data: {
          library: { connect: { userId } },
          artist: { create: { name, visibility: Visibility.private } },
        },
      });
    }

    const ids: string[] = [];
    for (let page = 1; page <= names.length; page++) {
      const { results, total } = await service.librarySearch(userId, {
        query: 'Echo',
        page,
        pageSize: 1,
        filters: { visibility: 'private', categories: ['artist'] },
      });
      expect(total).toBe(names.length);
      ids.push(...results.map((result) => result.id));
    }

    expect(new Set(ids).size).toBe(names.length);
  });
});
