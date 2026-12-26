import { apiClient } from '@/lib/api-client';
import type {
  GetLibraryArtistsResponseDto,
  LibraryArtistListSortBy,
  LibraryListSort,
} from '@repo/contracts';
import { GetLibraryArtistsResponseSchema } from '@repo/contracts';

export const getLibraryArtists = (
  page = 1,
  limit = 20,
  sort: LibraryListSort<LibraryArtistListSortBy> = {},
  genreId?: string,
) => {
  const { sortBy, sortOrder } = sort;
  const query = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
    ...(genreId ? { genreId } : {}),
    ...(sortBy && sortOrder ? { sortBy, sortOrder } : {}),
  });

  return apiClient<GetLibraryArtistsResponseDto>(`library/artists?${query.toString()}`, {
    method: 'GET',
    zodSchema: GetLibraryArtistsResponseSchema,
  });
};
