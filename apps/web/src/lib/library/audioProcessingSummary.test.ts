import type { ZodTrack } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { summarizeAudioProcessing } from './audioProcessingSummary';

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
