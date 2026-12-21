import { apiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import type { BulkTrackItem } from '@/lib/types/library';
import type { ZodAlbumInfer } from '@repo/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bulkCreateLibraryTracks, createImportProgress } from './bulkCreateLibraryTracks';

vi.mock('@/lib/api-client', () => ({ apiClient: vi.fn() }));

const album = { id: 'album-1', artists: [{ id: 'artist-1' }] } as unknown as ZodAlbumInfer;

const item = (index: number, overrides: Partial<BulkTrackItem> = {}): BulkTrackItem => ({
  id: `local-${index}`,
  file: new File(['audio'], `${index}.mp3`, { type: 'audio/mpeg' }),
  title: `Track ${index}`,
  trackNumber: index,
  diskNumber: 1,
  explicit: false,
  ...overrides,
});

type Call = { endpoint: string; body: any };
let calls: Call[] = [];
const creations = () => calls.filter((call) => call.endpoint.endsWith('/tracks/bulk'));
const uploadedIds = () =>
  calls
    .filter((call) => call.endpoint.endsWith('/audio'))
    .map((call) => JSON.parse((call.body as FormData).get('trackIds') as string)[0]);

/** A server that stores every track and file, except where `fail` returns an error. */
function server(fail: (call: Call, index: number) => Error | undefined = () => undefined) {
  calls = [];
  let nextId = 0;
  vi.mocked(apiClient).mockImplementation(async (endpoint, options) => {
    const call = { endpoint, body: options?.body as any };
    calls.push(call);
    const error = fail(call, calls.length - 1);
    if (error) throw error;
    if (endpoint.endsWith('/audio')) return { success: true } as never;
    return {
      success: true,
      data: { tracks: call.body.tracks.map(() => ({ id: `server-${++nextId}` })) },
    } as never;
  });
}

describe('bulkCreateLibraryTracks', () => {
  beforeEach(() => server());

  it('creates the tracks and sends one file per request', async () => {
    const progress = await bulkCreateLibraryTracks({ album, tracks: [item(1), item(2)] });

    expect(creations()).toHaveLength(1);
    expect(creations()[0].body.tracks[0]).toMatchObject({
      artistIds: ['artist-1'],
      fileSize: 5,
      fileType: 'audio/mpeg',
    });
    expect(uploadedIds()).toEqual(['server-1', 'server-2']);
    expect(progress.storedAudio).toEqual({ 'local-1': true, 'local-2': true });
    expect(progress.failures).toEqual({});
  });

  it('splits more than 50 tracks into several requests', async () => {
    const tracks = Array.from({ length: 51 }, (_, index) => item(index + 1));

    await bulkCreateLibraryTracks({ album, tracks });

    expect(creations().map((call) => call.body.tracks.length)).toEqual([50, 1]);
    expect(uploadedIds()).toHaveLength(51);
  });

  it('keeps going after a failed file and retries only that file', async () => {
    const tracks = [item(1), item(2), item(3)];
    const progress = createImportProgress();
    server((_, index) => (index === 2 ? new Error('Network down') : undefined));

    await bulkCreateLibraryTracks({ album, tracks, progress });

    expect(Object.keys(progress.storedAudio)).toEqual(['local-1', 'local-3']);
    expect(progress.failures).toEqual({ 'local-2': 'Network down' });

    server();
    await bulkCreateLibraryTracks({ album, tracks, progress });

    expect(creations()).toHaveLength(0);
    expect(uploadedIds()).toEqual(['server-2']);
    expect(progress.failures).toEqual({});
  });

  it('stops sending files once the storage quota is full', async () => {
    const full = new ApiError(413, 'Payload Too Large', {
      error: { message: { message: 'Storage quota exceeded', usedBytes: 9, limitBytes: 10 } },
    });
    server((call) => (call.endpoint.endsWith('/audio') ? full : undefined));

    const progress = await bulkCreateLibraryTracks({ album, tracks: [item(1), item(2)] });

    expect(uploadedIds()).toHaveLength(1);
    expect(Object.values(progress.failures)).toEqual([
      expect.stringContaining('Storage full'),
      expect.stringContaining('Storage full'),
    ]);
  });

  it('records nothing as created when track creation fails', async () => {
    const progress = createImportProgress();
    server(() => new Error('Server error'));

    await expect(bulkCreateLibraryTracks({ album, tracks: [item(1)], progress })).rejects.toThrow(
      'Server error',
    );

    expect(progress.trackIds).toEqual({});
    expect(uploadedIds()).toEqual([]);
  });

  it('does not create a staged genre again on retry', async () => {
    const tracks = [item(1, { genreIds: ['local:pending:genre:1'] })];
    const createLibraryGenre = vi.fn().mockResolvedValue({ data: { id: 'genre-1' } });
    const params = {
      album,
      tracks,
      pendingGenres: [{ id: 'local:pending:genre:1', name: 'Shoegaze' }],
      createLibraryGenre,
      progress: createImportProgress(),
    };
    server(() => new Error('Server error'));
    await expect(bulkCreateLibraryTracks(params)).rejects.toThrow();

    server();
    await bulkCreateLibraryTracks(params);

    expect(createLibraryGenre).toHaveBeenCalledTimes(1);
    expect(creations()[0].body.tracks[0].genreIds).toEqual(['genre-1']);
  });
});
