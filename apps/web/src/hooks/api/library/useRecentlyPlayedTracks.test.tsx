import type { GetListenHistoryResponse } from '@repo/contracts';
import { customRenderHook } from '@repo/testing/web';
import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildHistoryPage } from '@/components/app/test-utils/listen-history-fixtures';
import { getListenHistory } from './requests/getListenHistory';
import {
  RECENTLY_PLAYED_MAX_PAGES,
  RECENTLY_PLAYED_PAGE_LIMIT,
  useRecentlyPlayedTracks,
} from './useRecentlyPlayedTracks';

vi.mock('./requests/getListenHistory');

const trackIds = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${prefix}${i + 1}`);

/** Serves `pages[page - 1]`; `total` makes the hook believe more pages exist. */
function serveHistory(pages: string[][], total: number) {
  vi.mocked(getListenHistory).mockImplementation(async ({ page = 1 } = {}) =>
    buildHistoryPage(pages[page - 1] ?? [], {
      page,
      limit: RECENTLY_PLAYED_PAGE_LIMIT,
      total,
    }),
  );
}

describe('useRecentlyPlayedTracks', () => {
  beforeEach(() => {
    vi.mocked(getListenHistory).mockReset();
  });

  it('fetches the next page when the first page repeats few tracks', async () => {
    const repeated = Array.from({ length: RECENTLY_PLAYED_PAGE_LIMIT }, (_, i) =>
      i % 2 === 0 ? 'a' : 'b',
    );
    serveHistory([repeated, trackIds('t', 10)], RECENTLY_PLAYED_PAGE_LIMIT + 10);

    const { result } = customRenderHook(() => useRecentlyPlayedTracks({ enabled: true }));

    await waitFor(() => expect(result.current.tracks).toHaveLength(12));
    expect(result.current.tracks.map((t) => t.id)).toEqual(['a', 'b', ...trackIds('t', 10)]);
    expect(vi.mocked(getListenHistory).mock.calls.map(([params]) => params?.page)).toEqual([1, 2]);
  });

  it('stops requesting pages once 12 unique tracks are known', async () => {
    serveHistory([trackIds('t', 12), trackIds('u', 12)], 100);

    const { result } = customRenderHook(() => useRecentlyPlayedTracks({ enabled: true }));

    await waitFor(() => expect(result.current.tracks).toHaveLength(12));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(getListenHistory).toHaveBeenCalledTimes(1);
  });

  it('stops at the page ceiling when history keeps repeating the same tracks', async () => {
    const repeated = Array.from({ length: RECENTLY_PLAYED_PAGE_LIMIT }, (_, i) =>
      i % 2 === 0 ? 'a' : 'b',
    );
    vi.mocked(getListenHistory).mockImplementation(
      async ({ page = 1 } = {}): Promise<GetListenHistoryResponse> =>
        buildHistoryPage(repeated, { page, limit: RECENTLY_PLAYED_PAGE_LIMIT, total: 100_000 }),
    );

    const { result } = customRenderHook(() => useRecentlyPlayedTracks({ enabled: true }));

    await waitFor(() => expect(getListenHistory).toHaveBeenCalledTimes(RECENTLY_PLAYED_MAX_PAGES));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(getListenHistory).toHaveBeenCalledTimes(RECENTLY_PLAYED_MAX_PAGES);
    expect(result.current.tracks.map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('does not request history while disabled', async () => {
    const { result } = customRenderHook(() => useRecentlyPlayedTracks({ enabled: false }));

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(getListenHistory).not.toHaveBeenCalled();
    expect(result.current.tracks).toEqual([]);
  });
});
