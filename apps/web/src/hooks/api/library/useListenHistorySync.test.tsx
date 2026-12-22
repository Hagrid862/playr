import type { GetListenHistoryResponse } from '@repo/contracts';
import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import { customRenderHook } from '@repo/testing/web';
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildHistoryPage } from '@/components/app/test-utils/listen-history-fixtures';
import { bumpListenHistoryRefresh } from '@/lib/playback/listen-history-refresh';
import { getListenHistory } from './requests/getListenHistory';
import { listenHistoryInfiniteQueryKey } from './useListenHistoryInfinite';
import { REFRESH_ATTEMPT_DELAYS_MS, useListenHistorySync } from './useListenHistorySync';

vi.mock('./requests/getListenHistory');

const LIMIT = 50;
const OLD = buildHistoryPage(['a'], { listenIdPrefix: 'old' });
const NEW = buildHistoryPage(['b', 'a'], { listenIdPrefix: 'new' });

function setup(responses: GetListenHistoryResponse[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const key = listenHistoryInfiniteQueryKey(LIMIT);
  queryClient.setQueryData<InfiniteData<GetListenHistoryResponse>>(key, {
    pages: [OLD],
    pageParams: [1],
  });
  vi.mocked(getListenHistory).mockReset();
  responses.forEach((response) => vi.mocked(getListenHistory).mockResolvedValueOnce(response));
  vi.mocked(getListenHistory).mockResolvedValue(responses[responses.length - 1]);

  customRenderHook(() => useListenHistorySync({ enabled: true, limit: LIMIT }), { queryClient });

  return {
    headId: () =>
      queryClient.getQueryData<InfiniteData<GetListenHistoryResponse>>(key)?.pages[0]?.data
        ?.items[0]?.id,
  };
}

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('useListenHistorySync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps re-fetching until a listen recorded late shows up', async () => {
    // The API saves the listen after the first two GETs have already answered.
    const { headId } = setup([OLD, OLD, NEW]);

    act(() => bumpListenHistoryRefresh());
    await advance(REFRESH_ATTEMPT_DELAYS_MS[0]);
    expect(getListenHistory).toHaveBeenCalledTimes(1);
    expect(headId()).toBe('old-1-0');

    await advance(REFRESH_ATTEMPT_DELAYS_MS[1]);
    expect(getListenHistory).toHaveBeenCalledTimes(2);
    expect(headId()).toBe('old-1-0');

    await advance(REFRESH_ATTEMPT_DELAYS_MS[2]);
    expect(getListenHistory).toHaveBeenCalledTimes(3);
    expect(headId()).toBe('new-1-0');
  });

  it('stops re-fetching once the new listen is found', async () => {
    const { headId } = setup([NEW]);

    act(() => bumpListenHistoryRefresh());
    await advance(10_000);

    expect(headId()).toBe('new-1-0');
    expect(getListenHistory).toHaveBeenCalledTimes(1);
  });

  it('gives up after a bounded number of attempts when no listen is recorded', async () => {
    setup([OLD]);

    act(() => bumpListenHistoryRefresh());
    await advance(60_000);

    expect(getListenHistory).toHaveBeenCalledTimes(REFRESH_ATTEMPT_DELAYS_MS.length);
  });
});
