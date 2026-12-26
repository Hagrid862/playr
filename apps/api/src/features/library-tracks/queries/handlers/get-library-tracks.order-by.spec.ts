import { describe, expect, it } from 'vitest';
import { buildGetLibraryTracksOrderBy } from './get-library-tracks.order-by';

describe('buildGetLibraryTracksOrderBy', () => {
  it('returns default order with tie-breaker when sort omitted', () => {
    expect(buildGetLibraryTracksOrderBy(undefined, undefined)).toEqual([
      { track: { trackNumber: 'asc' } },
      { track: { id: 'asc' } },
    ]);
  });

  it('returns default when sortBy is set but sortOrder is missing', () => {
    expect(buildGetLibraryTracksOrderBy('duration', undefined)).toEqual([
      { track: { trackNumber: 'asc' } },
      { track: { id: 'asc' } },
    ]);
  });

  it('returns default when sortOrder is set but sortBy is missing', () => {
    expect(buildGetLibraryTracksOrderBy(undefined, 'asc')).toEqual([
      { track: { trackNumber: 'asc' } },
      { track: { id: 'asc' } },
    ]);
  });

  it('maps duration with tie-breaker', () => {
    expect(buildGetLibraryTracksOrderBy('duration', 'desc')).toEqual([
      { track: { duration: 'desc' } },
      { track: { id: 'asc' } },
    ]);
  });

  it('maps trackNumber with tie-breaker', () => {
    expect(buildGetLibraryTracksOrderBy('trackNumber', 'asc')).toEqual([
      { track: { trackNumber: 'asc' } },
      { track: { id: 'asc' } },
    ]);
  });

  it.each(['asc', 'desc'] as const)('maps addedAt %s to the library track creation date', (dir) => {
    expect(buildGetLibraryTracksOrderBy('addedAt', dir)).toEqual([
      { createdAt: dir },
      { track: { id: 'asc' } },
    ]);
  });

  it('maps diskNumber with tie-breaker', () => {
    expect(buildGetLibraryTracksOrderBy('diskNumber', 'desc')).toEqual([
      { track: { diskNumber: 'desc' } },
      { track: { id: 'asc' } },
    ]);
  });
});
