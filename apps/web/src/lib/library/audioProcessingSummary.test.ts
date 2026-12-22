import type { ZodTrack } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { hasCompleteAudio, summarizeAudioProcessing } from './audioProcessingSummary';

const track = (...statuses: string[]) =>
  ({ audioFiles: statuses.map((status) => ({ status })) }) as Pick<ZodTrack, 'audioFiles'>;

describe('summarizeAudioProcessing', () => {
  it('counts each track once by its audio files', () => {
    expect(
      summarizeAudioProcessing([
        track('complete'),
        track('complete', 'processing'),
        track('pending'),
        track('failed', 'failed'),
        track('failed', 'complete'),
        track(),
        { audioFiles: undefined },
      ]),
    ).toEqual({ total: 5, ready: 2, processing: 2, failed: 1 });
  });
});

describe('hasCompleteAudio', () => {
  it('needs at least one finished file', () => {
    expect(hasCompleteAudio(track('failed', 'complete'))).toBe(true);
    expect(hasCompleteAudio(track('failed'))).toBe(false);
    expect(hasCompleteAudio(track('pending', 'processing'))).toBe(false);
    expect(hasCompleteAudio({ audioFiles: undefined })).toBe(false);
  });
});
