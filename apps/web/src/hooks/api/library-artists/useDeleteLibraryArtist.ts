import { ApiError } from '@/lib/api-error';
import { useLibraryStore } from '@/stores/library.store';
import type { DeleteLibraryArtistResponse } from '@repo/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  invalidateLibraryArtistAlbumsInfinite,
  invalidateLibraryArtistsInfinite,
} from '../invalidateLibraryInfiniteQueries';
import { deleteLibraryArtist } from './requests/deleteLibraryArtist';

export const useDeleteLibraryArtist = () => {
  const queryClient = useQueryClient();
  const removePrivateArtist = useLibraryStore((state) => state.removePrivateArtist);

  return useMutation<DeleteLibraryArtistResponse, ApiError, string>({
    mutationFn: deleteLibraryArtist,
    onSuccess: (_, id) => {
      // Dropped, not refetched: Back must not show the artist as if they were still there.
      queryClient.removeQueries({ queryKey: ['library', 'artists', id] });
      queryClient.invalidateQueries({ queryKey: ['library', 'artists'] });
      void invalidateLibraryArtistsInfinite(queryClient);
      void invalidateLibraryArtistAlbumsInfinite(queryClient, id);

      removePrivateArtist(id);
    },
  });
};
