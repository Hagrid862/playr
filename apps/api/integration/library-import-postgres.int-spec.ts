import { getQueueToken } from '@nestjs/bullmq';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { copyFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AudioProcessingWorker } from '../src/features/audio-processing/audio-processing.worker';
import { AudioTranscodeService } from '../src/features/audio-processing/audio-transcode.service';
import { WaveformService } from '../src/features/audio-processing/waveform.service';
import { SearchService } from '../src/features/search/services/search.service';
import { JwtAuthGuard } from '../src/shared/guards/jwt-auth.guard';
import { PrismaService } from '../src/shared/services/prisma.service';
import { StorageService } from '../src/shared/services/storage.service';
import { createIntegrationApp } from './test-utils';

// Set PG_TEST_DATABASE_URL to a disposable database with Prisma migrations applied.
const databaseUrl = process.env.PG_TEST_DATABASE_URL;
const prefix = `f7_${randomUUID().replaceAll('-', '').slice(0, 8)}`;

/** A short mono WAV. Every seed gives other audio of exactly the same size. */
function wav(seed: number) {
  const samples = 800;
  const file = Buffer.alloc(44 + samples * 2);
  file.write('RIFF', 0);
  file.writeUInt32LE(36 + samples * 2, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(8000, 24);
  file.writeUInt32LE(16000, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(samples * 2, 40);
  for (let index = 0; index < samples; index++) {
    file.writeInt16LE(((index * seed) % 2000) - 1000, 44 + index * 2);
  }
  return file;
}

const sha256 = (file: Buffer) => createHash('sha256').update(file).digest('hex');

describe.skipIf(!databaseUrl)('Repeating an album import with PostgreSQL', () => {
  /** Two API instances over one database, each with its own connections. */
  let apps: INestApplication[] = [];
  let prisma: PrismaService;
  let userId: string;
  let artistId: string;

  const objects = new Map<string, Buffer>();
  /** Lets a test hold an upload, to decide the order in which two requests proceed. */
  let beforeStore: (() => Promise<void>) | undefined;
  const storage = {
    uploadFile: async (body: Buffer, _bucket: string, key: string) => {
      await beforeStore?.();
      objects.set(key, body);
      return { key, url: `https://storage.test/${key}` };
    },
    getFile: async (_bucket: string, key: string) => objects.get(key)!,
    getFileStream: async (_bucket: string, key: string) => ({
      stream: Readable.from([objects.get(key)!]),
    }),
    deleteFile: async (_bucket: string, key: string) => {
      objects.delete(key);
    },
  };

  const createApp = async () => {
    const { app } = await createIntegrationApp((builder) =>
      builder
        .overrideProvider(PrismaService)
        .useClass(PrismaService)
        .overrideProvider(StorageService)
        .useValue(storage)
        .overrideProvider(WaveformService)
        .useValue({ generateWaveform: async () => [0] })
        .overrideProvider(AudioTranscodeService)
        .useValue({
          transcode: (input: string, output: string) => copyFile(input, output),
          getMimeType: () => 'audio/mpeg',
        })
        .overrideGuard(JwtAuthGuard)
        .useValue({
          canActivate: (context: ExecutionContext) => {
            context.switchToHttp().getRequest().user = { user: { id: userId } };
            return true;
          },
        }),
    );
    return app;
  };

  beforeAll(async () => {
    const originalDatabaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = databaseUrl!;
    try {
      apps = [await createApp(), await createApp()];
      prisma = apps[0].get(PrismaService);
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
    const artist = await api()
      .post('/library/artists')
      .send({ name: `${prefix} artist` })
      .expect(201);
    artistId = artist.body.data.id;
  });

  afterAll(async () => {
    if (apps.length === 0) return;
    try {
      // Unset when setup failed. Prisma drops an undefined filter and would delete every row.
      if (userId) {
        const owned = { some: { userId } };
        await prisma.client.track.deleteMany({ where: { access: owned } });
        await prisma.client.album.deleteMany({ where: { access: owned } });
        await prisma.client.artist.deleteMany({ where: { access: owned } });
        await prisma.client.user.deleteMany({ where: { id: userId } });
      }
    } finally {
      await Promise.all(apps.map((app) => app.close()));
    }
  });

  const api = (instance = 0) => request(apps[instance].getHttpServer());

  const albumRequest = (name: string, files: Buffer[]) => ({
    name: `${prefix} ${name}`,
    type: 'album',
    releaseDate: '2020-01-01T00:00:00.000Z',
    artistIds: [artistId],
    fileSha256s: files.map(sha256),
  });

  const createAlbum = async (name: string, files: Buffer[] = []): Promise<string> => {
    const response = await api().post('/library/albums').send(albumRequest(name, files));
    expect(response.status).toBe(201);
    return response.body.data.id;
  };

  const trackItem = (title: string, trackNumber: number, file: Buffer) => ({
    title,
    trackNumber,
    diskNumber: 1,
    explicit: false,
    artistIds: [artistId],
    fileSize: file.length,
    fileType: 'audio/wav',
    fileSha256: sha256(file),
  });

  const createTracks = (albumId: string, tracks: ReturnType<typeof trackItem>[], instance = 0) =>
    api(instance).post(`/library/albums/${albumId}/tracks/bulk`).send({ tracks });

  const trackIds = (response: { body: { data: { tracks: { id: string }[] } } }) =>
    response.body.data.tracks.map((track) => track.id);

  const upload = (albumId: string, trackId: string, file: Buffer, instance = 0) =>
    api(instance)
      .post(`/library/albums/${albumId}/tracks/bulk/audio`)
      .field('trackIds', JSON.stringify([trackId]))
      .attach('files', file, { filename: 'song.wav', contentType: 'audio/wav' });

  const countTracks = (albumId: string) => prisma.client.track.count({ where: { albumId } });
  const countOriginals = (albumId: string) =>
    prisma.client.audioFile.count({ where: { track: { albumId }, isOriginal: true } });

  it('resumes into one searchable album with one original per track', async () => {
    const files = [wav(3), wav(5)];
    const albumId = await createAlbum('Źródło', files);
    const tracks = [trackItem('One', 1, files[0]), trackItem('Two', 2, files[1])];

    // Over the quota: refused before any track exists.
    await prisma.client.user.update({ where: { id: userId }, data: { storageQuotaBytes: 100n } });
    await createTracks(albumId, tracks).expect(413);
    expect(await countTracks(albumId)).toBe(0);
    await prisma.client.user.update({ where: { id: userId }, data: { storageQuotaBytes: null } });

    // Interrupted after the first file.
    const ids = trackIds(await createTracks(albumId, tracks).expect(201));
    await upload(albumId, ids[0], files[0]).expect(201);

    // The same form sent again after a reload finds the album and its tracks.
    expect(await createAlbum('Źródło', files)).toBe(albumId);
    expect(trackIds(await createTracks(albumId, tracks).expect(201))).toEqual(ids);
    await upload(albumId, ids[0], files[0]).expect(201);
    await upload(albumId, ids[1], files[1]).expect(201);

    // "Add content" after a reload numbers the files by their names.
    const renumbered = [trackItem('One', 7, files[0]), trackItem('Two', 8, files[1])];
    expect(trackIds(await createTracks(albumId, renumbered).expect(201))).toEqual(ids);

    expect(await countTracks(albumId)).toBe(2);
    expect(await countOriginals(albumId)).toBe(2);
    const found = await apps[0].get(SearchService).librarySearch(userId, {
      query: `${prefix} zrodlo`,
      page: 1,
      pageSize: 20,
      filters: { visibility: 'private', categories: ['album'] },
    });
    expect(found.results.map((result) => result.id)).toEqual([albumId]);
  });

  it('finds the same tracks when the titles were edited before sending and not after', async () => {
    const files = [wav(41), wav(43)];
    const albumId = await createAlbum('Edited', files);
    const edited = [trackItem('My title', 1, files[0]), trackItem('My other title', 2, files[1])];
    const ids = trackIds(await createTracks(albumId, edited).expect(201));
    await upload(albumId, ids[0], files[0]).expect(201);
    await upload(albumId, ids[1], files[1]).expect(201);

    // After a reload the form reads the titles from the tags again.
    expect(await createAlbum('Edited', files)).toBe(albumId);
    const fromTags = [trackItem('01 tag', 1, files[0]), trackItem('02 tag', 2, files[1])];
    expect(trackIds(await createTracks(albumId, fromTags).expect(201))).toEqual(ids);
    expect(await countTracks(albumId)).toBe(2);
  });

  it('keeps two different files of one size apart', async () => {
    const [first, second] = [wav(7), wav(11)];
    expect(second.length).toBe(first.length);
    const albumId = await createAlbum('Sizes');

    const [firstId] = trackIds(
      await createTracks(albumId, [trackItem('Take', 1, first)]).expect(201),
    );
    await upload(albumId, firstId, first).expect(201);
    const [secondId] = trackIds(
      await createTracks(albumId, [trackItem('Take', 1, second)]).expect(201),
    );

    expect(secondId).not.toBe(firstId);
    // Other audio for a track that has some is refused, not silently dropped.
    await upload(albumId, firstId, second).expect(409);
    await upload(albumId, secondId, second).expect(201);
    expect(await countOriginals(albumId)).toBe(2);
  });

  it('does not add an existing album to a different set of files', async () => {
    const file = wav(13);
    const albumId = await createAlbum('Taken', [file]);
    const [id] = trackIds(await createTracks(albumId, [trackItem('One', 1, file)]).expect(201));
    await upload(albumId, id, file).expect(201);

    await api()
      .post('/library/albums')
      .send(albumRequest('Taken', [wav(17)]))
      .expect(409);
  });

  // Five requests spread over both instances, as two tabs repeating one import would.
  const instances = [0, 1, 0, 1, 0];

  it('creates one album when two instances receive the form at the same time', async () => {
    const file = wav(19);
    const albums = await Promise.all(
      instances.map((instance) =>
        api(instance)
          .post('/library/albums')
          .send(albumRequest('Race album', [file])),
      ),
    );

    expect(albums.map((response) => response.status)).toEqual(instances.map(() => 201));
    expect(new Set(albums.map((response) => response.body.data.id)).size).toBe(1);
  });

  it('creates one track when two instances create it at the same time', async () => {
    const file = wav(29);
    const albumId = await createAlbum('Race tracks');

    const created = await Promise.all(
      instances.map((instance) => createTracks(albumId, [trackItem('One', 1, file)], instance)),
    );

    expect(created.map((response) => response.status)).toEqual(instances.map(() => 201));
    expect(await countTracks(albumId)).toBe(1);
  });

  it('stores one original when two instances upload it at the same time', async () => {
    const file = wav(31);
    const albumId = await createAlbum('Race audio');
    const [id] = trackIds(await createTracks(albumId, [trackItem('One', 1, file)]).expect(201));

    const uploads = await Promise.all(
      instances.map((instance) => upload(albumId, id, file, instance)),
    );

    expect(uploads.map((response) => response.status)).toEqual(instances.map(() => 201));
    expect(await countOriginals(albumId)).toBe(1);
    expect([...objects.keys()].filter((key) => key.startsWith(`tracks/${id}/`))).toHaveLength(1);
  });

  it('processes an original again when its file is sent after processing failed', async () => {
    const file = wav(37);
    const albumId = await createAlbum('Failed');
    const [id] = trackIds(await createTracks(albumId, [trackItem('One', 1, file)]).expect(201));
    const add = vi.mocked(apps[0].get(getQueueToken('audio-processing')).add);
    add.mockClear();
    await upload(albumId, id, file).expect(201);
    const process = (call: number) =>
      apps[0]
        .get(AudioProcessingWorker)
        .process({ id: 'job', data: add.mock.calls[call][1] } as never);

    // The stored object is gone when the worker asks for it.
    for (const key of objects.keys()) {
      if (key.startsWith(`tracks/${id}/`)) objects.delete(key);
    }
    await expect(process(0)).rejects.toThrow();

    await upload(albumId, id, file).expect(201);
    expect(add).toHaveBeenCalledTimes(2);
    await process(1);

    await api().get(`/library/tracks/${id}/stream`).expect(200);
  });

  it('queues the original when the request that stored it could not', async () => {
    const file = wav(47);
    const albumId = await createAlbum('Orphan');
    const [id] = trackIds(await createTracks(albumId, [trackItem('One', 1, file)]).expect(201));
    const add = vi.mocked(apps[0].get(getQueueToken('audio-processing')).add);
    add.mockClear();
    add.mockRejectedValueOnce(new Error('Redis is down'));

    // Both requests are past their first look at the track before either stores anything,
    // and the second goes on only once the first has answered.
    let arrived = 0;
    let bothArrived!: () => void;
    let firstAnswered!: () => void;
    const both = new Promise<void>((resolve) => (bothArrived = resolve));
    const answered = new Promise<void>((resolve) => (firstAnswered = resolve));
    beforeStore = async () => {
      const mine = ++arrived;
      if (mine === 2) bothArrived();
      await both;
      if (mine === 2) await answered;
    };

    try {
      const send = () =>
        upload(albumId, id, file).then((response) => {
          firstAnswered();
          return response.status;
        });
      const statuses = await Promise.all([send(), send()]);

      expect(statuses.sort()).toEqual([201, 500]);
      const stored = await prisma.client.audioFile.findFirstOrThrow({ where: { trackId: id } });
      expect(add).toHaveBeenCalledTimes(2);
      expect(add.mock.lastCall![2]).toEqual({ jobId: stored.id });
    } finally {
      beforeStore = undefined;
    }
  });

  it('refuses bytes other than the ones a track was created for', async () => {
    const [declared, other] = [wav(53), wav(59)];
    const albumId = await createAlbum('Declared');
    const [id] = trackIds(await createTracks(albumId, [trackItem('One', 1, declared)]).expect(201));

    await upload(albumId, id, other).expect(409);
    expect(await countOriginals(albumId)).toBe(0);

    await upload(albumId, id, declared).expect(201);
    expect(
      trackIds(await createTracks(albumId, [trackItem('One', 1, declared)]).expect(201)),
    ).toEqual([id]);
    expect(await countTracks(albumId)).toBe(1);
    expect(await countOriginals(albumId)).toBe(1);
  });

  it('plays back what was imported once the queued job has run', async () => {
    const file = wav(23);
    const albumId = await createAlbum('Playable', [file]);
    const [id] = trackIds(await createTracks(albumId, [trackItem('One', 1, file)]).expect(201));
    const queue = apps[0].get(getQueueToken('audio-processing'));
    const add = vi.mocked(queue.add);
    add.mockClear();
    await upload(albumId, id, file).expect(201);
    await api().get(`/library/tracks/${id}/stream`).expect(404);

    expect(add).toHaveBeenCalledTimes(1);
    const [, data] = add.mock.calls[0];
    await apps[0].get(AudioProcessingWorker).process({ id: 'job', data } as never);

    const stream = await api()
      .get(`/library/tracks/${id}/stream`)
      .buffer(true)
      .parse((response, done) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((stream.body as Buffer).equals(file)).toBe(true);
  });
});
