import { getTrackAudioState } from '@/lib/library/trackAudioState';
import type { GetLibraryTracksResponse } from '@repo/contracts';

const PROCESSING_POLL_MS = 3000;

/**
 * A row with audio still processing cannot be played, so a list that shows one is fetched
 * again until it can.
 */
export function pollWhileProcessing(pages: (GetLibraryTracksResponse | undefined)[]) {
  const isProcessing = pages.some((page) =>
    page?.data?.items.some((track) => getTrackAudioState(track).isProcessing),
  );
  return isProcessing ? PROCESSING_POLL_MS : false;
}
