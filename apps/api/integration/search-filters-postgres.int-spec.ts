import { createExtendedPrismaClient, Visibility, type ExtendedPrismaClient } from '@repo/db';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SearchService } from '../src/features/search/services/search.service';
import type { PrismaService } from '../src/shared/services/prisma.service';

// Set PG_TEST_DATABASE_URL to a disposable database with Prisma migrations applied.
const databaseUrl = process.env.PG_TEST_DATABASE_URL;
const prefix = `f9_${randomUUID().replaceAll('-', '').slice(0, 8)}`;

describe.skipIf(!databaseUrl)('Search filters with PostgreSQL', () => {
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
    const access = { create: { userId, role: 'owner' as const } };

    for (const verified of [true, false]) {
      const label = verified ? 'verified' : 'unverified';
      const artist = await prisma.artist.create({
        data: { name: `${prefix} ${label} artist`, visibility: Visibility.private, verified },
      });
      const album = await prisma.album.create({
        data: {
          name: `${prefix} ${label} album`,
          visibility: Visibility.private,
          artists: { connect: { id: artist.id } },
          access,
          libraryAlbums: { create: { library } },
        },
      });
      await prisma.track.create({
        data: {
          title: `${prefix} ${label} track`,
          visibility: Visibility.private,
          album: { connect: { id: album.id } },
          artists: { connect: { id: artist.id } },
          access,
          libraryTracks: { create: { library } },
        },
      });
    }
  });

  afterAll(async () => {
    if (!prisma) return;
    try {
      // Unset when setup failed. Prisma drops an undefined filter and would delete every user.
      if (userId) {
        await prisma.track.deleteMany({ where: { title: { startsWith: prefix } } });
        await prisma.album.deleteMany({ where: { name: { startsWith: prefix } } });
        await prisma.artist.deleteMany({ where: { name: { startsWith: prefix } } });
        await prisma.user.deleteMany({ where: { id: userId } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it.each(['search', 'librarySearch'] as const)(
    '%s keeps albums and tracks of verified artists only',
    async (method) => {
      const { results } = await service[method](userId, {
        query: prefix,
        page: 1,
        pageSize: 20,
        filters: {
          visibility: 'private',
          categories: ['album', 'track'],
          track: { verified: true },
        },
      });

      expect(results.map((result) => result.name).sort()).toEqual([
        `${prefix} verified album`,
        `${prefix} verified track`,
      ]);
    },
  );
});
