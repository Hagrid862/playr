import { libraryStorageUsageQueryKey } from '@/hooks/api/library/useLibraryStorageUsage';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bulkCreateLibraryTracks } from './requests/bulkCreateLibraryTracks';
import type {
  BulkCreateLibraryTracksParams,
  ImportProgress,
} from './requests/bulkCreateLibraryTracks';

export const useBulkCreateLibraryTracks = () => {
  const queryClient = useQueryClient();

  return useMutation<ImportProgress, Error, BulkCreateLibraryTracksParams>({
    mutationFn: bulkCreateLibraryTracks,
    // A failed attempt may still have saved some tracks.
    onSettled: (_, __, { album }) => {
      queryClient.invalidateQueries({
        queryKey: ['library', 'tracks'],
      });
      queryClient.invalidateQueries({
        queryKey: ['library', 'albums', album.id],
      });
      queryClient.invalidateQueries({
        queryKey: ['library', 'albums'],
      });
      queryClient.invalidateQueries({ queryKey: libraryStorageUsageQueryKey });
    },
  });
};
