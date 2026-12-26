import type { GetLibraryTracksResponse } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { pollWhileProcessing } from './pollWhileProcessing';

const page = (status: string) =>
  ({
    data: { items: [{ audioFiles: [{ status }] }] },
  }) as unknown as GetLibraryTracksResponse;

describe('pollWhileProcessing', () => {
  it('keeps fetching while a listed track is still processing', () => {
    expect(pollWhileProcessing([page('complete'), page('processing')])).toBe(3000);
    expect(pollWhileProcessing([page('pending')])).toBe(3000);
  });

  it('stops once every track is settled', () => {
    expect(pollWhileProcessing([page('complete'), page('failed'), undefined])).toBe(false);
  });
});
