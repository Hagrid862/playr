import { apiClient } from '@/lib/api-client';
import type { GetLibraryArtistsResponseDto, LibraryListSort } from '@repo/contracts';
import { GetLibraryArtistsResponseSchema } from '@repo/contracts';

export const getLibraryArtists = (page = 1, limit = 20, sort: LibraryListSort = {}) => {
  const { sortBy, sortOrder } = sort;
  const query = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
    ...(sortBy && sortOrder ? { sortBy, sortOrder } : {}),
  });

  return apiClient<GetLibraryArtistsResponseDto>(`library/artists?${query.toString()}`, {
    method: 'GET',
    zodSchema: GetLibraryArtistsResponseSchema,
  });
};
