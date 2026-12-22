import type { GetListenHistoryResponse } from '@repo/contracts';
import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import { customRenderHook } from '@repo/testing/web';
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildCurrentTrack,
  buildHistoryPage,
} from '@/components/app/test-utils/listen-history-fixtures';
import { bumpListenHistoryRefresh } from '@/lib/playback/listen-history-refresh';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { getListenHistory } from './requests/getListenHistory';
import {
  listenHistoryInfiniteQueryKey,
  useListenHistoryInfinite,
} from './useListenHistoryInfinite';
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
    vi.mocked(getListenHistory).mockReset();
    usePlayerStore.setState({ currentTrack: buildCurrentTrack('b') });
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

  it('does not stop at the previous track when skipping quickly', async () => {
    // "next, next": the listen of the skipped track "x" lands before the one of "b".
    const skipped = buildHistoryPage(['x', 'a'], { listenIdPrefix: 'skipped' });
    const { headId } = setup([skipped, NEW]);

    act(() => bumpListenHistoryRefresh());
    await advance(10_000);

    expect(headId()).toBe('new-1-0');
    expect(getListenHistory).toHaveBeenCalledTimes(2);
  });

  /** Sync next to a mounted infinite query whose first request has not answered yet. */
  function setupWithPendingQuery(cached?: GetListenHistoryResponse) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const key = listenHistoryInfiniteQueryKey(LIMIT);
    if (cached) {
      queryClient.setQueryData<InfiniteData<GetListenHistoryResponse>>(key, {
        pages: [cached],
        pageParams: [1],
      });
    }
    let answer: (response: GetListenHistoryResponse) => void = () => {};
    vi.mocked(getListenHistory)
      .mockImplementationOnce(
        () =>
          new Promise<GetListenHistoryResponse>((resolve) => {
            answer = resolve;
          }),
      )
      .mockResolvedValue(NEW);

    customRenderHook(
      () => {
        useListenHistoryInfinite({ limit: LIMIT });
        useListenHistorySync({ enabled: true, limit: LIMIT });
      },
      { queryClient },
    );

    return {
      /** Delivers the snapshot the pending request read before the listen was saved. */
      answerPending: async () => {
        await act(async () => {
          answer(OLD);
          await vi.advanceTimersByTimeAsync(0);
        });
      },
      headId: () =>
        queryClient.getQueryData<InfiniteData<GetListenHistoryResponse>>(key)?.pages[0]?.data
          ?.items[0]?.id,
    };
  }

  it('recovers when a slower first load overwrites the refreshed page', async () => {
    const { headId, answerPending } = setupWithPendingQuery();

    act(() => bumpListenHistoryRefresh());
    await advance(REFRESH_ATTEMPT_DELAYS_MS[0]);
    await answerPending();
    await advance(10_000);

    expect(headId()).toBe('new-1-0');
  });

  it('does not let an in-flight refetch overwrite the new listen', async () => {
    const { headId, answerPending } = setupWithPendingQuery(OLD);

    act(() => bumpListenHistoryRefresh());
    await advance(10_000);
    await answerPending();

    expect(headId()).toBe('new-1-0');
  });
});
