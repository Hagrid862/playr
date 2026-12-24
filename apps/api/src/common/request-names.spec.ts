import {
  BulkCreateLibraryTracksRequestSchema,
  CreateLibraryAlbumRequestSchema,
  CreateLibraryArtistRequestSchema,
  CreateLibraryGenreRequestSchema,
  CreateLibraryTrackRequestSchema,
  UpdateLibraryAlbumRequestSchema,
  UpdateLibraryArtistRequestSchema,
  UpdateLibraryGenreRequestSchema,
  UpdateLibraryTrackRequestSchema,
} from '@repo/contracts';
import { describe, expect, it } from 'vitest';

const track = (title: string) => ({ title, albumId: 'album-1', artistIds: ['artist-1'] });

const cases = [
  ['new artist', CreateLibraryArtistRequestSchema.shape.name],
  ['artist', UpdateLibraryArtistRequestSchema.shape.name],
  ['new album', CreateLibraryAlbumRequestSchema.shape.name],
  ['album', UpdateLibraryAlbumRequestSchema.shape.name],
  ['new genre', CreateLibraryGenreRequestSchema.shape.name],
  ['genre', UpdateLibraryGenreRequestSchema.shape.name],
  ['new track', CreateLibraryTrackRequestSchema.shape.title],
  ['track', UpdateLibraryTrackRequestSchema.shape.title],
] as const;

describe('names in library requests', () => {
  it.each(cases)('rejects a %s name made of spaces and trims a real one', (_label, schema) => {
    expect(schema.safeParse('   ').success).toBe(false);
    expect(schema.parse('  Aurora ')).toBe('Aurora');
  });

  it('applies the same rule to bulk track titles', () => {
    expect(BulkCreateLibraryTracksRequestSchema.safeParse({ tracks: [track('  ')] }).success).toBe(
      false,
    );
    expect(
      BulkCreateLibraryTracksRequestSchema.parse({ tracks: [track(' Echo ')] }).tracks[0]?.title,
    ).toBe('Echo');
  });
});
