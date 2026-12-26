import type { GetLibraryGenreResponse } from '@repo/contracts';
import { ApiError } from '@/lib/api-error';
import { useQuery } from '@tanstack/react-query';
import { getLibraryGenre } from './requests/getLibraryGenre';

export const useLibraryGenre = (id: string) => {
  return useQuery<GetLibraryGenreResponse, Error>({
    queryKey: ['library', 'genres', id],
    queryFn: () => getLibraryGenre(id),
    enabled: !!id,
    // A missing genre is an answer, not a fault: say so at once.
    retry: (failureCount, error) =>
      !(error instanceof ApiError && [401, 404].includes(error.status)) && failureCount < 3,
  });
};
