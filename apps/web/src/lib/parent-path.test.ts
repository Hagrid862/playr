import { describe, expect, it } from 'vitest';
import { getParentPath } from './parent-path';

describe('getParentPath', () => {
  it.each([
    ['/app/library/albums/', '/app/library/overview'],
    ['/app/library/songs', '/app/library/overview'],
    ['/app/library/albums/create', '/app/library/albums'],
    ['/app/library/albums/a1', '/app/library/albums'],
    ['/app/library/albums/a1/edit', '/app/library/albums/a1'],
    ['/app/library/albums/a1/add-content', '/app/library/albums/a1'],
    ['/app/library/albums/a1/songs/s1/edit', '/app/library/albums/a1'],
    ['/app/library/artists/r1', '/app/library/artists'],
    ['/app/library/genres/g1', '/app/library/genres'],
    ['/app/playlists/create', '/app/playlists'],
    ['/app/playlists/p1', '/app/playlists'],
    ['/app/playlists/p1/edit', '/app/playlists/p1'],
    ['/app/new', '/app'],
  ])('%s goes up to %s', (from, to) => {
    expect(getParentPath(from)).toBe(to);
  });
});
