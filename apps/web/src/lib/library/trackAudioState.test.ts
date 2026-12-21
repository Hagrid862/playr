import { audioFileBuilder } from '@repo/testing';
import { ProcessingStatus } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { getTrackAudioState } from './trackAudioState';

const files = (...statuses: ProcessingStatus[]) =>
  statuses.map((status) => audioFileBuilder({ status }));

describe('getTrackAudioState', () => {
  it.each([
    ['no audio files', undefined, false, false],
    ['an empty list', files(), false, false],
    ['a complete file', files(ProcessingStatus.complete), false, false],
    ['a pending file', files(ProcessingStatus.complete, ProcessingStatus.pending), true, false],
    ['a file being processed', files(ProcessingStatus.processing), true, false],
    ['only failed files', files(ProcessingStatus.failed, ProcessingStatus.failed), false, true],
    ['one failed file', files(ProcessingStatus.failed, ProcessingStatus.complete), false, false],
  ])('reads %s', (_, audioFiles, isProcessing, isFailed) => {
    expect(getTrackAudioState({ audioFiles })).toEqual({ isProcessing, isFailed });
  });
});
