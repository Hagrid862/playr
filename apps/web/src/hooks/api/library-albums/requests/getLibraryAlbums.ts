import { apiClient } from '@/lib/api-client';
import {
  GetLibraryAlbumsResponseSchema,
  type GetLibraryAlbumsResponse,
  type LibraryListSort,
} from '@repo/contracts';

export const getLibraryAlbums = (
  params: { page?: number; limit?: number; genreId?: string } & LibraryListSort = {},
) => {
  const { page = 1, limit = 20, genreId, sortBy, sortOrder } = params;
  const query = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
    ...(genreId ? { genreId } : {}),
    ...(sortBy && sortOrder ? { sortBy, sortOrder } : {}),
  });

  return apiClient<GetLibraryAlbumsResponse>(`library/albums?${query.toString()}`, {
    method: 'GET',
    zodSchema: GetLibraryAlbumsResponseSchema,
  });
};
