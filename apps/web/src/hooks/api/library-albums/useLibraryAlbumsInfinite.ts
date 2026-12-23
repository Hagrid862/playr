import type {
  GetLibraryAlbumsResponse,
  LibraryAlbumListSortBy,
  LibraryListSortOrder,
} from '@repo/contracts';
import { keepPreviousData, type InfiniteData, useInfiniteQuery } from '@tanstack/react-query';
import { getLibraryInfiniteNextPageParam } from '../getLibraryInfiniteNextPageParam';
import { getLibraryAlbums } from './requests/getLibraryAlbums';

type Params = {
  genreId?: string;
  artistId?: string;
  limit?: number;
  sortBy?: LibraryAlbumListSortBy;
  sortOrder?: LibraryListSortOrder;
};

type AlbumsInfiniteKey = readonly ['library', 'albums', 'infinite', number, string, string, string];

export const useLibraryAlbumsInfinite = ({
  genreId,
  artistId,
  limit = 50,
  sortBy,
  sortOrder,
}: Params = {}) => {
  const genreKey = genreId ?? 'all';
  const sortKey = sortBy && sortOrder ? `${sortBy}:${sortOrder}` : 'default';

  return useInfiniteQuery<
    GetLibraryAlbumsResponse,
    Error,
    InfiniteData<GetLibraryAlbumsResponse>,
    AlbumsInfiniteKey,
    number
  >({
    queryKey: ['library', 'albums', 'infinite', limit, genreKey, artistId ?? 'all', sortKey],
    queryFn: ({ pageParam }) =>
      getLibraryAlbums({
        page: pageParam,
        limit,
        genreId,
        artistId,
        sortBy,
        sortOrder,
      }),
    initialPageParam: 1,
    getNextPageParam: getLibraryInfiniteNextPageParam,
    /** The old list stays while a new sort or filter loads. */
    placeholderData: keepPreviousData,
  });
};
