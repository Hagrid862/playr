import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JwtAuthGuard } from '../src/shared/guards/jwt-auth.guard';
import { PrismaService } from '../src/shared/services/prisma.service';
import { createIntegrationApp } from './test-utils';

// Set PG_TEST_DATABASE_URL to a disposable database with Prisma migrations applied.
const databaseUrl = process.env.PG_TEST_DATABASE_URL;
const prefix = `b47_${randomUUID().replaceAll('-', '').slice(0, 8)}`;

// Sorting, filtering and paging of the library lists, which only a real database can show.
describe.skipIf(!databaseUrl)('Browsing the library with PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userId: string;
  let otherUserId: string;
  let genreId: string;
  const artistIds: Record<string, string> = {};
  const albumIds: string[] = [];
  const trackIds: string[] = [];

  const added = (day: number) => new Date(Date.UTC(2026, 0, day));

  beforeAll(async () => {
    const originalDatabaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = databaseUrl!;
    try {
      ({ app } = await createIntegrationApp((builder) =>
        builder
          .overrideProvider(PrismaService)
          .useClass(PrismaService)
          .overrideGuard(JwtAuthGuard)
          .useValue({
            canActivate: (context: ExecutionContext) => {
              context.switchToHttp().getRequest().user = { user: { id: userId } };
              return true;
            },
          }),
      ));
      prisma = app.get(PrismaService);
    } finally {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }

    const user = await prisma.client.user.create({
      data: {
        username: prefix,
        firstName: 'Browse',
        password: 'not-a-real-hash',
        library: { create: {} },
      },
      include: { library: true },
    });
    userId = user.id;
    const libraryId = user.library!.id;

    const genre = await prisma.client.genre.create({
      data: { name: `${prefix} genre`, slug: `${prefix}genre`, kind: 'custom', libraryId },
    });
    genreId = genre.id;

    let day = 1;
    for (const name of ['Zeus', 'łona', 'Ludzie', 'abba']) {
      const artist = await prisma.client.artist.create({
        data: { name, libraryArtists: { create: { libraryId, createdAt: added(day++) } } },
      });
      artistIds[name] = artist.id;
    }

    const album = async (
      name: string,
      artist: string,
      year: number | null,
      options: { genre?: boolean; unknown?: boolean } = {},
    ) => {
      const created = await prisma.client.album.create({
        data: {
          name,
          releaseDate: year === null ? null : new Date(Date.UTC(year, 5, 1)),
          systemKind: options.unknown ? 'unknown_bucket' : 'none',
          artists: { connect: { id: artistIds[artist]! } },
          libraryAlbums: { create: { libraryId, createdAt: added(day++) } },
          ...(options.genre ? { genres: { create: { genreId } } } : {}),
        },
      });
      albumIds.push(created.id);
      return created.id;
    };
    const track = async (albumId: string, title: string, artist: string, trackNumber: number) => {
      const created = await prisma.client.track.create({
        data: {
          title,
          albumId,
          trackNumber,
          diskNumber: 1,
          artists: { connect: { id: artistIds[artist]! } },
          libraryTracks: { create: { libraryId, createdAt: added(day++) } },
        },
      });
      trackIds.push(created.id);
    };

    const zima = await album('Zima', 'Zeus', 2001, { genre: true });
    const lato = await album('łąki', 'łona', 2020);
    const lawa = await album('Lawa', 'abba', null);
    const bucket = await album('Aaa unknown', 'Ludzie', null, { unknown: true });

    await track(zima, 'Żar', 'Zeus', 1);
    await track(zima, 'ananas', 'Zeus', 2);
    await track(lato, 'Łódź', 'łona', 1);
    await track(lawa, 'Lód', 'abba', 1);
    await track(bucket, 'Sam', 'Ludzie', 1);

    // A second account: none of this may show up in the lists asserted below.
    const other = await prisma.client.user.create({
      data: {
        username: `${prefix}_other`,
        firstName: 'Other',
        password: 'not-a-real-hash',
        library: { create: {} },
      },
      include: { library: true },
    });
    otherUserId = other.id;
    const otherLibraryId = other.library!.id;
    const stranger = await prisma.client.artist.create({
      data: {
        name: 'Obcy',
        libraryArtists: { create: { libraryId: otherLibraryId, createdAt: added(day++) } },
      },
    });
    artistIds['Obcy'] = stranger.id;
    const foreign = await prisma.client.album.create({
      data: {
        name: 'Obcy album',
        releaseDate: new Date(Date.UTC(2030, 0, 1)),
        artists: { connect: { id: stranger.id } },
        libraryAlbums: { create: { libraryId: otherLibraryId, createdAt: added(day++) } },
      },
    });
    albumIds.push(foreign.id);
    const foreignTrack = await prisma.client.track.create({
      data: {
        title: 'Obcy utwór',
        albumId: foreign.id,
        trackNumber: 1,
        diskNumber: 1,
        artists: { connect: { id: stranger.id } },
        libraryTracks: { create: { libraryId: otherLibraryId, createdAt: added(day++) } },
      },
    });
    trackIds.push(foreignTrack.id);
  });

  afterAll(async () => {
    if (!app) return;
    try {
      // Unset when setup failed. Prisma drops an undefined filter and would delete every row.
      if (userId) {
        await prisma.client.track.deleteMany({ where: { id: { in: trackIds } } });
        await prisma.client.album.deleteMany({ where: { id: { in: albumIds } } });
        await prisma.client.artist.deleteMany({ where: { id: { in: Object.values(artistIds) } } });
        await prisma.client.genre.deleteMany({ where: { id: genreId } });
        await prisma.client.user.deleteMany({
          where: { id: { in: [userId, ...(otherUserId ? [otherUserId] : [])] } },
        });
      }
    } finally {
      await app.close();
    }
  });

  const get = async (url: string) => {
    const response = await request(app.getHttpServer()).get(url).expect(200);
    return response.body.data as { items: any[]; total: number };
  };

  /** Reads the list two rows at a time, as the pages of the web app would. */
  const allPages = async (url: string, name: (item: any) => string) => {
    const names: string[] = [];
    for (let page = 1; page <= 4; page++) {
      const { items, total } = await get(`${url}&limit=2&page=${page}`);
      names.push(...items.map(name));
      if (names.length >= total) break;
    }
    return names;
  };

  const albums = (query: string) => allPages(`/library/albums?${query}`, (item) => item.album.name);
  const artists = (query: string) =>
    allPages(`/library/artists?${query}`, (item) => item.artist.name);
  const tracks = (query: string) => allPages(`/library/tracks?${query}`, (item) => item.title);

  it.each([
    ['sortBy=name&sortOrder=asc', ['Lawa', 'łąki', 'Zima', 'Aaa unknown']],
    ['sortBy=name&sortOrder=desc', ['Zima', 'łąki', 'Lawa', 'Aaa unknown']],
    ['sortBy=artist&sortOrder=asc', ['Lawa', 'łąki', 'Zima', 'Aaa unknown']],
    ['sortBy=year&sortOrder=desc', ['łąki', 'Zima', 'Lawa', 'Aaa unknown']],
    ['sortBy=year&sortOrder=asc', ['Zima', 'łąki', 'Lawa', 'Aaa unknown']],
    ['sortBy=addedAt&sortOrder=desc', ['Lawa', 'łąki', 'Zima', 'Aaa unknown']],
  ])('sorts every album before paging: %s', async (query, expected) => {
    expect(await albums(query)).toEqual(expected);
  });

  it('filters albums by genre and by artist', async () => {
    expect(await albums(`genreId=${genreId}&sortBy=name&sortOrder=asc`)).toEqual(['Zima']);
    expect(await albums(`artistId=${artistIds['łona']}`)).toEqual(['łąki']);
    expect(await albums(`artistId=${artistIds['łona']}&genreId=${genreId}`)).toEqual([]);
  });

  it('sorts artists the Polish way and finds them by the genre of their albums', async () => {
    expect(await artists('sortBy=name&sortOrder=asc')).toEqual(['abba', 'Ludzie', 'łona', 'Zeus']);
    expect(await artists('sortBy=name&sortOrder=desc')).toEqual(['Zeus', 'łona', 'Ludzie', 'abba']);
    expect(await artists(`genreId=${genreId}`)).toEqual(['Zeus']);
  });

  it.each([
    ['sortBy=title&sortOrder=asc', ['ananas', 'Lód', 'Łódź', 'Sam', 'Żar']],
    ['sortBy=artist&sortOrder=asc', ['Lód', 'Sam', 'Łódź', 'Żar', 'ananas']],
    ['sortBy=album&sortOrder=asc', ['Lód', 'Łódź', 'Żar', 'ananas', 'Sam']],
    ['sortBy=year&sortOrder=desc', ['Łódź', 'Żar', 'ananas', 'Sam', 'Lód']],
    ['sortBy=addedAt&sortOrder=desc', ['Sam', 'Lód', 'Łódź', 'ananas', 'Żar']],
  ])('sorts every song before paging: %s', async (query, expected) => {
    expect(await tracks(query)).toEqual(expected);
  });

  it('filters songs by artist and genre and says which of an artist’s songs have audio', async () => {
    const { items, total } = await get(
      `/library/tracks?artistId=${artistIds['Zeus']}&sortBy=title&sortOrder=asc`,
    );

    expect(total).toBe(2);
    expect(items.map((item) => item.title)).toEqual(['ananas', 'Żar']);
    expect(items[0].audioFiles).toEqual([]);
    expect(await tracks(`genreId=${genreId}&sortBy=title&sortOrder=asc`)).toEqual([]);
  });

  it('gives nothing for another account’s artist', async () => {
    expect(await albums(`artistId=${artistIds['Obcy']}`)).toEqual([]);
    expect(await tracks(`artistId=${artistIds['Obcy']}`)).toEqual([]);
  });

  it('lists an artist’s albums newest first', async () => {
    const { items } = await get(`/library/artists/${artistIds['abba']}/albums?limit=10`);

    expect(items.map((item) => item.album.name)).toEqual(['Lawa']);
  });
});
