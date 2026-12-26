import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type LibraryViewType = 'row' | 'grid';

interface LibraryViewState {
  albumsView: LibraryViewType;
  artistsView: LibraryViewType;
  setAlbumsView: (view: LibraryViewType) => void;
  setArtistsView: (view: LibraryViewType) => void;
}

/**
 * List or grid, remembered on the device. `localStorage` is read before the first render, so the
 * page does not flash the other view.
 */
export const useLibraryViewStore = create<LibraryViewState>()(
  persist(
    (set) => ({
      albumsView: 'grid',
      artistsView: 'grid',
      setAlbumsView: (albumsView) => set({ albumsView }),
      setArtistsView: (artistsView) => set({ artistsView }),
    }),
    { name: 'library-view-storage', storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);
