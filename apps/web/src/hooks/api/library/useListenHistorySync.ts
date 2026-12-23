import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { mergeListenHistoryFirstPage } from './mergeListenHistoryFirstPage';

/**
 * The API records a listen after the playback state is saved and nothing tells the client when
 * that write lands. So after the player bumps the refresh token we re-fetch page 1, waiting these
 * delays (ms) before the first and each following attempt, until a new newest listen of the
 * current track shows up. The token is bumped when a track starts (play, next, previous), on a
 * restart through "previous" and on resume within the first 5 seconds; other pauses, resumes and
 * seeks make no requests. Attempts are bounded, so this is never an endless poll.
 */
export const REFRESH_ATTEMPT_DELAYS_MS = [400, 1500, 4000] as const;

type Params = {
  enabled: boolean;
  limit?: number;
};

/**
 * When History is open, refetch page 1 after play/pause, skip, or seek (via listenHistoryRefreshToken),
 * retrying a few times until the newly recorded listen appears.
 * Does nothing while History is closed.
 */
export function useListenHistorySync({ enabled, limit = 20 }: Params) {
  const queryClient = useQueryClient();
  const { listenHistoryRefreshToken } = usePlayerStore();
  const lastSeenTokenRef = useRef(listenHistoryRefreshToken);

  useEffect(() => {
    if (!enabled) {
      lastSeenTokenRef.current = listenHistoryRefreshToken;
      return;
    }

    if (listenHistoryRefreshToken === lastSeenTokenRef.current) {
      return;
    }

    lastSeenTokenRef.current = listenHistoryRefreshToken;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const scheduleAttempt = (index: number) => {
      timer = setTimeout(() => {
        void mergeListenHistoryFirstPage(queryClient, limit)
          .then(({ changed, headTrackId }) => {
            // After a quick "next, next" the newest listen can still be the skipped track's.
            return changed && headTrackId === usePlayerStore.getState().currentTrack?.trackId;
          })
          .catch(() => {
            // Non-critical: keep showing cached history
            return false;
          })
          .then((newListenFound) => {
            if (cancelled || newListenFound || index + 1 >= REFRESH_ATTEMPT_DELAYS_MS.length) {
              return;
            }
            scheduleAttempt(index + 1);
          });
      }, REFRESH_ATTEMPT_DELAYS_MS[index]);
    };
    scheduleAttempt(0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled, listenHistoryRefreshToken, limit, queryClient]);
}
