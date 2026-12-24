import { createHash } from 'node:crypto';
import { apiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import { endSession } from '@/lib/session-boundary';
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

  it('reports a file that a track already on the album holds, whatever its title', async () => {
    const held = {
      ...album,
      tracks: [{ id: 'server-1', title: 'Track 1' }],
    } as unknown as ZodAlbumInfer;
    vi.mocked(apiClient).mockImplementation(async (endpoint) => {
      if (endpoint.endsWith('/audio')) return { success: true } as never;
      return { success: true, data: { tracks: [{ id: 'server-1', title: 'Track 1' }] } } as never;
    });

    const progress = await bulkCreateLibraryTracks({ album: held, tracks: [item(1)] });

    expect(progress.alreadyPresent).toEqual({ 'local-1': 'Track 1' });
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

  const sized = (index: number, size: number) =>
    item(index, { file: new File(['x'.repeat(size)], `${index}.mp3`, { type: 'audio/mpeg' }) });

  const quotaError = (usedBytes: number, limitBytes: number) =>
    new ApiError(413, 'Payload Too Large', {
      error: { message: { message: 'Storage quota exceeded', usedBytes, limitBytes } },
    });

  it('after a full quota skips larger files but still sends the ones that fit', async () => {
    const tracks = [sized(1, 20), sized(2, 30), sized(3, 5)];
    // Room for 10 bytes: the first file is refused.
    server((call) =>
      call.endpoint.endsWith('/audio') &&
      (call.body as FormData).get('files') &&
      ((call.body as FormData).get('files') as File).size > 10
        ? quotaError(90, 100)
        : undefined,
    );

    const progress = await bulkCreateLibraryTracks({ album, tracks });

    expect(uploadedIds()).toEqual(['server-1', 'server-3']);
    expect(Object.keys(progress.storedAudio)).toEqual(['local-3']);
    expect(progress.failures['local-2']).toContain('Storage full');
  });

  /** A server that counts stored bytes and, like the API, refuses a batch that cannot fit. */
  function serverWithRoom(limit: number) {
    let used = 0;
    server((call) => {
      const incoming = call.endpoint.endsWith('/audio')
        ? ((call.body as FormData).get('files') as File).size
        : call.body.tracks.reduce((total: number, track: any) => total + track.fileSize, 0);
      if (used + incoming > limit) return quotaError(used, limit);
      if (call.endpoint.endsWith('/audio')) used += incoming;
      return undefined;
    });
  }

  it('saves the files that fit when their batch as a whole does not', async () => {
    const tracks = [sized(1, 20), sized(2, 30), sized(3, 5)];
    serverWithRoom(30);

    const progress = await bulkCreateLibraryTracks({ album, tracks });

    expect(Object.keys(progress.storedAudio)).toEqual(['local-1', 'local-3']);
    expect(Object.keys(progress.trackIds)).toEqual(['local-1', 'local-3']);
    expect(progress.failures).toEqual({ 'local-2': expect.stringContaining('Storage full') });
  });

  it('goes on to later batches after a batch did not fit', async () => {
    const tracks = [
      sized(1, 100),
      ...Array.from({ length: 49 }, (_, index) => sized(index + 2, 1)),
      sized(51, 1),
    ];
    serverWithRoom(60);

    const progress = await bulkCreateLibraryTracks({ album, tracks });

    expect(Object.keys(progress.storedAudio)).toHaveLength(50);
    expect(progress.storedAudio['local-51']).toBe(true);
    expect(Object.keys(progress.failures)).toEqual(['local-1']);
  });

  it('identifies every file by its content', async () => {
    const tracks = [
      item(1, { file: new File(['first'], '1.mp3', { type: 'audio/mpeg' }) }),
      item(2, { file: new File(['other'], '2.mp3', { type: 'audio/mpeg' }) }),
    ];

    await bulkCreateLibraryTracks({ album, tracks });

    const hashes = creations()[0].body.tracks.map((track: any) => track.fileSha256);
    expect(hashes[0]).toMatch(/^[0-9a-f]{64}$/);
    expect(hashes[1]).not.toBe(hashes[0]);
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

  it('identifies files over plain HTTP, where crypto.subtle is missing', async () => {
    vi.stubGlobal('crypto', {});
    // Larger than one chunk of the fallback.
    const bytes = 'abc'.repeat(2_000_000);
    const track = item(1, { file: new File([bytes], '1.mp3', { type: 'audio/mpeg' }) });

    try {
      await bulkCreateLibraryTracks({ album, tracks: [track] });
    } finally {
      vi.unstubAllGlobals();
    }

    expect(creations()[0].body.tracks[0].fileSha256).toBe(
      createHash('sha256').update(bytes).digest('hex'),
    );
  });

  it('reports one percentage across all files', async () => {
    const onProgress = vi.fn();
    vi.mocked(apiClient).mockImplementation(async (endpoint, options) => {
      if (endpoint.endsWith('/audio')) {
        options?.onUploadProgress?.(null);
        options?.onUploadProgress?.(50);
        options?.onUploadProgress?.(100);
        return { success: true } as never;
      }
      return { success: true, data: { tracks: [{ id: 'server-1' }, { id: 'server-2' }] } } as never;
    });

    await bulkCreateLibraryTracks({ album, tracks: [item(1), item(2)], onProgress });

    expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([
      { phase: 'creating' },
      ...[null, null, 25, 50, 50, null, 75, 100].map((percent) => ({
        phase: 'uploading',
        percent,
      })),
    ]);
  });

  it.each([
    ['while a file is being sent', (call: Call) => call.endpoint.endsWith('/audio')],
    ['while the tracks are being created', (call: Call) => call.endpoint.endsWith('/tracks/bulk')],
  ])('sends nothing more when the session ends %s', async (_, endsSession) => {
    const progress = createImportProgress();
    let sentBeforeEnd = 0;
    server((call) => {
      if (!endsSession(call) || sentBeforeEnd > 0) return undefined;
      sentBeforeEnd = calls.length;
      // Logging out or switching accounts aborts the request in flight.
      endSession();
      return new DOMException('The operation was aborted', 'AbortError');
    });

    await expect(
      bulkCreateLibraryTracks({ album, tracks: [item(1), item(2)], progress }),
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(calls).toHaveLength(sentBeforeEnd);
    expect(progress.failures).toEqual({});
  });

  it('sends nothing when the session ends while a file is being hashed', async () => {
    const tracks = [item(1)];
    const pending = bulkCreateLibraryTracks({ album, tracks });
    endSession();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(calls).toEqual([]);
  });
});
