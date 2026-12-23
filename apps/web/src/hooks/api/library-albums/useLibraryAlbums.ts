import { useLibraryStore } from '@/stores/library.store';
import type { GetLibraryAlbumsResponse, LibraryListSort } from '@repo/contracts';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getLibraryAlbums } from './requests/getLibraryAlbums';

export const useLibraryAlbums = (
  params: { page?: number; limit?: number; genreId?: string } & LibraryListSort = {},
) => {
  const { page = 1, limit = 20, genreId, sortBy, sortOrder } = params;
  const setPrivateAlbums = useLibraryStore((state) => state.setPrivateAlbums);

  const query = useQuery<GetLibraryAlbumsResponse, Error>({
    queryKey: ['library', 'albums', page, limit, genreId, sortBy, sortOrder],
    queryFn: () => getLibraryAlbums({ page, limit, genreId, sortBy, sortOrder }),
  });

  useEffect(() => {
    if (genreId) return;
    if (query.data?.data?.items) {
      // Extract albums from the LibraryAlbum relation
      const albums = query.data.data.items
        .map((item) => item.album)
        .filter((album): album is NonNullable<typeof album> => !!album);

      setPrivateAlbums(albums);
    }
  }, [genreId, query.data, setPrivateAlbums]);

  return query;
};
