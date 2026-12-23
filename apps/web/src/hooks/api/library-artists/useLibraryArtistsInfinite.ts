import type {
  GetLibraryArtistsResponseDto,
  LibraryArtistListSortBy,
  LibraryListSortOrder,
} from '@repo/contracts';
import { keepPreviousData, type InfiniteData, useInfiniteQuery } from '@tanstack/react-query';
import { getLibraryInfiniteNextPageParam } from '../getLibraryInfiniteNextPageParam';
import { getLibraryArtists } from './requests/getLibraryArtists';

type Params = {
  limit?: number;
  genreId?: string;
  sortBy?: LibraryArtistListSortBy;
  sortOrder?: LibraryListSortOrder;
  enabled?: boolean;
};

type ArtistsInfiniteKey = readonly ['library', 'artists', 'infinite', number, string, string];

export const useLibraryArtistsInfinite = ({
  limit = 50,
  genreId,
  sortBy,
  sortOrder,
  enabled = true,
}: Params = {}) => {
  const sortKey = sortBy && sortOrder ? `${sortBy}:${sortOrder}` : 'default';

  return useInfiniteQuery<
    GetLibraryArtistsResponseDto,
    Error,
    InfiniteData<GetLibraryArtistsResponseDto>,
    ArtistsInfiniteKey,
    number
  >({
    queryKey: ['library', 'artists', 'infinite', limit, genreId ?? 'all', sortKey],
    queryFn: ({ pageParam }) => getLibraryArtists(pageParam, limit, { sortBy, sortOrder }, genreId),
    initialPageParam: 1,
    getNextPageParam: getLibraryInfiniteNextPageParam,
    /** The old list stays while a new sort or filter loads. */
    placeholderData: keepPreviousData,
    enabled,
  });
};
