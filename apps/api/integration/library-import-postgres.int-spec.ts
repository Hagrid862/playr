import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SearchService } from '../src/features/search/services/search.service';
import { JwtAuthGuard } from '../src/shared/guards/jwt-auth.guard';
import { PrismaService } from '../src/shared/services/prisma.service';
import { StorageService } from '../src/shared/services/storage.service';
import { createIntegrationApp } from './test-utils';

// Set PG_TEST_DATABASE_URL to a disposable database with Prisma migrations applied.
const databaseUrl = process.env.PG_TEST_DATABASE_URL;
const prefix = `f7_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
const FILE_SIZE = 1000;

describe.skipIf(!databaseUrl)('Repeating an album import with PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userId: string;

  const uploadFile = vi.fn(async (_body: Buffer, _bucket: string, key: string) => ({
    key,
    url: `https://storage.test/${key}`,
  }));

  beforeAll(async () => {
    const originalDatabaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = databaseUrl!;
    try {
      ({ app } = await createIntegrationApp((builder) =>
        builder
          .overrideProvider(PrismaService)
          .useClass(PrismaService)
          .overrideProvider(StorageService)
          .useValue({ uploadFile, deleteFile: vi.fn().mockResolvedValue(undefined) })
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
        firstName: 'Import',
        password: 'not-a-real-hash',
        library: { create: {} },
      },
    });
    userId = user.id;
  });

  afterAll(async () => {
    if (!app) return;
    try {
      const owned = { some: { userId } };
      await prisma.client.track.deleteMany({ where: { access: owned } });
      await prisma.client.album.deleteMany({ where: { access: owned } });
      await prisma.client.artist.deleteMany({ where: { access: owned } });
      await prisma.client.user.deleteMany({ where: { id: userId } });
    } finally {
      await app.close();
    }
  });

  const api = () => request(app.getHttpServer());

  it('ends with one playable, searchable album however often the steps are sent', async () => {
    const artist = await api()
      .post('/library/artists')
      .send({ name: `${prefix} artist` })
      .expect(201);
    const albumRequest = {
      name: `${prefix} Źródło`,
      type: 'album',
      releaseDate: '2020-01-01T00:00:00.000Z',
      artistIds: [artist.body.data.id],
    };

    const album = await api().post('/library/albums').send(albumRequest).expect(201);
    const albumId: string = album.body.data.id;
    const repeatedAlbum = await api().post('/library/albums').send(albumRequest).expect(201);
    expect(repeatedAlbum.body.data.id).toBe(albumId);

    const tracks = ['One', 'Two'].map((title, index) => ({
      title,
      trackNumber: index + 1,
      diskNumber: 1,
      explicit: false,
      artistIds: [artist.body.data.id],
      fileSize: FILE_SIZE,
      fileType: 'audio/mpeg',
    }));
    const createTracks = () =>
      api().post(`/library/albums/${albumId}/tracks/bulk`).send({ tracks });
    const uploadAudio = (trackId: string) =>
      api()
        .post(`/library/albums/${albumId}/tracks/bulk/audio`)
        .field('trackIds', JSON.stringify([trackId]))
        .attach('files', Buffer.alloc(FILE_SIZE), {
          filename: 'song.mp3',
          contentType: 'audio/mpeg',
        });

    // Over the quota: refused before any track exists.
    await prisma.client.user.update({ where: { id: userId }, data: { storageQuotaBytes: 100n } });
    await createTracks().expect(413);
    expect(await prisma.client.track.count({ where: { albumId } })).toBe(0);
    await prisma.client.user.update({ where: { id: userId }, data: { storageQuotaBytes: null } });

    // Interrupted after the first file.
    const first = await createTracks().expect(201);
    const ids: string[] = first.body.data.tracks.map((track: { id: string }) => track.id);
    await uploadAudio(ids[0]).expect(201);

    // Sent again from the beginning, as after a reload or a lost response.
    await api().post('/library/albums').send(albumRequest).expect(409);
    const second = await createTracks().expect(201);
    expect(second.body.data.tracks.map((track: { id: string }) => track.id)).toEqual(ids);
    await uploadAudio(ids[0]).expect(201);
    await uploadAudio(ids[1]).expect(201);

    expect(await prisma.client.track.count({ where: { albumId } })).toBe(2);
    expect(
      await prisma.client.audioFile.count({ where: { track: { albumId }, isOriginal: true } }),
    ).toBe(2);
    expect(uploadFile).toHaveBeenCalledTimes(2);

    const found = await app.get(SearchService).librarySearch(userId, {
      query: `${prefix} zrodlo`,
      page: 1,
      pageSize: 20,
      filters: { visibility: 'private', categories: ['album'] },
    });
    expect(found.results.map((result) => result.id)).toEqual([albumId]);
  });
});
