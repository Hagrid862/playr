import { apiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import { endSession } from '@/lib/session-boundary';
import type { BulkTrackItem } from '@/lib/types/library';
import type { ZodAlbumInfer } from '@repo/contracts';
import { customRenderHook } from '@repo/testing/web';
import { useBlocker } from '@tanstack/react-router';
import { act } from '@testing-library/react';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAlbumImport } from './useAlbumImport';

vi.mock('@/lib/api-client', () => ({ apiClient: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ useBlocker: vi.fn() }));
vi.mock('sonner', () => ({ toast: { info: vi.fn() } }));

const request = {
  album: { id: 'album-1', artists: [{ id: 'artist-1' }] } as unknown as ZodAlbumInfer,
  tracks: [
    {
      id: 'local-1',
      file: new File(['audio'], 'song.mp3', { type: 'audio/mpeg' }),
      title: 'Song',
      trackNumber: 1,
      diskNumber: 1,
      explicit: false,
    } satisfies BulkTrackItem,
  ],
  cover: new File(['image'], 'cover.png', { type: 'image/png' }),
};

let endpoints: string[] = [];

function server(failing?: string) {
  endpoints = [];
  vi.mocked(apiClient).mockImplementation(async (endpoint) => {
    const step = endpoint.replace('library/albums/album-1/', '');
    endpoints.push(step);
    if (step === failing) throw new Error(`${step} failed`);
    return { success: true, data: { tracks: [{ id: 'server-1' }] } } as never;
  });
}

describe('useAlbumImport', () => {
  beforeEach(() => server());

  const setup = () => customRenderHook(() => useAlbumImport()).result;

  it('saves the cover after the tracks and reports nothing on success', async () => {
    const result = setup();

    await act(() => result.current.run(request));

    expect(endpoints).toEqual(['tracks/bulk', 'tracks/bulk/audio', 'cover']);
    expect(result.current.report).toBeNull();
  });

  it.each([
    ['tracks/bulk', ['tracks/bulk'], ['tracks/bulk', 'tracks/bulk/audio', 'cover']],
    ['tracks/bulk/audio', ['tracks/bulk', 'tracks/bulk/audio', 'cover'], ['tracks/bulk/audio']],
    ['cover', ['tracks/bulk', 'tracks/bulk/audio', 'cover'], ['cover']],
  ])('after a failure at %s, a retry sends only what is missing', async (step, first, retry) => {
    const result = setup();
    server(step);

    await act(() => result.current.run(request));

    expect(endpoints).toEqual(first);
    expect(result.current.report).not.toBeNull();

    server();
    await act(() => result.current.run(result.current.report!.request));

    expect(endpoints).toEqual(retry);
    expect(result.current.report).toBeNull();
  });

  it('does not send the cover once the session that started the import has ended', async () => {
    const result = setup();
    server();
    const respond = vi.mocked(apiClient).getMockImplementation()!;
    vi.mocked(apiClient).mockImplementation(async (endpoint, options) => {
      const response = await respond(endpoint, options);
      if (endpoint.endsWith('/audio')) endSession();
      return response as never;
    });

    await act(() => result.current.run(request));

    expect(endpoints).toEqual(['tracks/bulk', 'tracks/bulk/audio']);
  });

  it('does not keep the page locked when the cover is never sent', async () => {
    const result = setup();
    server('tracks/bulk');

    await act(() => result.current.run(request));

    const blocker = vi.mocked(useBlocker).mock.lastCall?.[0] as unknown as {
      enableBeforeUnload: () => boolean;
    };
    expect(blocker.enableBeforeUnload()).toBe(false);
  });

  it('says when a file was already in the album under another title', async () => {
    vi.mocked(apiClient).mockResolvedValue({
      success: true,
      data: { tracks: [{ id: 'server-1', title: 'Old title' }] },
    } as never);
    const result = setup();

    await act(() => result.current.run(request));

    expect(toast.info).toHaveBeenCalledWith('Already in this album, so not added again: Old title');
  });

  it('leaves the cover alone when no track fits, so the album is unchanged', async () => {
    const full = new ApiError(413, 'Payload Too Large', {
      error: { message: { message: 'Storage quota exceeded', usedBytes: 10, limitBytes: 10 } },
    });
    endpoints = [];
    vi.mocked(apiClient).mockImplementation(async (endpoint) => {
      endpoints.push(endpoint.replace('library/albums/album-1/', ''));
      throw full;
    });
    const result = setup();

    await act(() => result.current.run(request));

    expect(endpoints).not.toContain('cover');
    expect(result.current.report?.progress.failures['local-1']).toContain('Storage full');
  });
});
