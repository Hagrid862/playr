import type { ZodTrackListItem } from '@repo/contracts';

/**
 * A track is processing while any of its audio files still is, and failed once
 * every file failed. A track without audio files is neither.
 */
export function getTrackAudioState({ audioFiles }: Pick<ZodTrackListItem, 'audioFiles'>) {
  const files = audioFiles ?? [];
  const isProcessing = files.some(
    (file) => file.status === 'pending' || file.status === 'processing',
  );
  const isFailed = files.length > 0 && files.every((file) => file.status === 'failed');
  return { isProcessing, isFailed };
}
