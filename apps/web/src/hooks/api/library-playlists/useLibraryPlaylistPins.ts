import { useAuthStore } from '@/stores/auth.store';
import type { GetLibraryPlaylistPinsResponse } from '@repo/contracts';
import { useQuery } from '@tanstack/react-query';
import { getLibraryPlaylistPins } from './requests/getLibraryPlaylistPins';

export const libraryPlaylistPinsQueryKey = ['library', 'playlist-pins'] as const;

export const useLibraryPlaylistPins = () => {
  // The sidebar stays mounted for guests, who have no pins to ask for.
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  return useQuery<GetLibraryPlaylistPinsResponse, Error>({
    queryKey: libraryPlaylistPinsQueryKey,
    queryFn: () => getLibraryPlaylistPins(),
    enabled: isAuthenticated,
  });
};
