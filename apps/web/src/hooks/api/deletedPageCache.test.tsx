import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useDeleteLibraryAlbum } from './library-albums/useDeleteLibraryAlbum';
import { useDeleteLibraryArtist } from './library-artists/useDeleteLibraryArtist';
import { useDeleteLibraryPlaylist } from './library-playlists/useLibraryPlaylistMutations';

vi.mock('./library-albums/requests/deleteLibraryAlbum', () => ({
  deleteLibraryAlbum: vi.fn().mockResolvedValue({ success: true }),
}));
vi.mock('./library-artists/requests/deleteLibraryArtist', () => ({
  deleteLibraryArtist: vi.fn().mockResolvedValue({ success: true }),
}));
vi.mock('./library-playlists/requests/deleteLibraryPlaylist', () => ({
  deleteLibraryPlaylist: vi.fn().mockResolvedValue({ success: true }),
}));

function setup<T>(hook: () => T, key: string[]) {
  const client = new QueryClient();
  client.setQueryData(key, { name: 'Deleted' });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...renderHook(hook, { wrapper }) };
}

describe('the cached page of something deleted', () => {
  it('is dropped for an album', async () => {
    const key = ['library', 'albums', 'a1'];
    const { client, result } = setup(useDeleteLibraryAlbum, key);
    await act(() => result.current.mutateAsync({ id: 'a1' }));
    expect(client.getQueryData(key)).toBeUndefined();
  });

  it('is dropped for an artist', async () => {
    const key = ['library', 'artists', 'r1'];
    const { client, result } = setup(useDeleteLibraryArtist, key);
    await act(() => result.current.mutateAsync('r1'));
    expect(client.getQueryData(key)).toBeUndefined();
  });

  it('is dropped for a playlist', async () => {
    const key = ['library', 'playlists', 'p1'];
    const { client, result } = setup(useDeleteLibraryPlaylist, key);
    await act(() => result.current.mutateAsync('p1'));
    expect(client.getQueryData(key)).toBeUndefined();
  });
});
