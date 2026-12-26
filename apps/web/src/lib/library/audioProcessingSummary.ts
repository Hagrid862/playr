import type { ZodTrackListItem } from '@repo/contracts';
import { getTrackAudioState } from './trackAudioState';

export interface AudioProcessingSummary {
  /** Tracks that have an audio file at all. */
  total: number;
  ready: number;
  processing: number;
  failed: number;
}

/** Whether a track has audio the player can actually play. */
export function hasCompleteAudio({ audioFiles }: Pick<ZodTrackListItem, 'audioFiles'>): boolean {
  return audioFiles?.some((f) => f.status === 'complete') ?? false;
}

/** Counts tracks by the state of their audio, the only measure of processing there is. */
export function summarizeAudioProcessing(
  tracks: Pick<ZodTrackListItem, 'audioFiles'>[],
): AudioProcessingSummary {
  const summary = { total: 0, ready: 0, processing: 0, failed: 0 };

  for (const track of tracks) {
    if (!track.audioFiles?.length) continue;
    summary.total += 1;
    const { isProcessing, isFailed } = getTrackAudioState(track);
    if (isProcessing) {
      summary.processing += 1;
    } else if (isFailed) {
      summary.failed += 1;
    } else {
      summary.ready += 1;
    }
  }

  return summary;
}
