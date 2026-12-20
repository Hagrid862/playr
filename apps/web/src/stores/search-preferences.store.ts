import { create, StateCreator } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage } from './idb-storage';
import type { SearchQuery } from '@repo/contracts';

export type SearchViewType = 'row' | 'grid';
export type SearchScope = 'all' | 'library';

interface SearchPreferencesState {
  viewType: SearchViewType;
  setViewType: (viewType: SearchViewType) => void;
  searchScope: SearchScope;
  setSearchScope: (searchScope: SearchScope) => void;
  isFiltersOpen: boolean;
  toggleFilters: () => void;
  accountReady: boolean;
  searchHistory: string[];
  addSearchToHistory: (query: string) => void;
  clearHistory: () => void;
  lastSearch: SearchQuery | null;
  setLastSearch: (search: SearchQuery | null) => void;
}

export const createSearchPreferencesStore: StateCreator<SearchPreferencesState> = (set) => ({
  viewType: 'grid',
  setViewType: (viewType) => set({ viewType }),
  searchScope: 'all',
  setSearchScope: (searchScope) => set({ searchScope }),
  isFiltersOpen: false,
  toggleFilters: () => set((state) => ({ isFiltersOpen: !state.isFiltersOpen })),
  accountReady: true,
  searchHistory: [],
  // TODO: Replace this frontend-only search history with a server-side implementation later.
  addSearchToHistory: (query) =>
    set((state) => {
      const trimmed = query.trim();
      if (!trimmed) return state;

      return {
        searchHistory: [trimmed, ...state.searchHistory.filter((q) => q !== trimmed)].slice(0, 10),
      };
    }),
  clearHistory: () => set({ searchHistory: [] }),
  lastSearch: null,
  setLastSearch: (lastSearch) => set({ lastSearch }),
});

export const useSearchPreferencesStore = create<SearchPreferencesState>()(
  persist(createSearchPreferencesStore, {
    name: 'search-preferences-storage',
    storage: idbStorage,
    partialize: ({ viewType, searchScope, isFiltersOpen }) => ({
      viewType,
      searchScope,
      isFiltersOpen,
    }),
    version: 1,
    migrate: (stored) => {
      const { viewType, searchScope, isFiltersOpen } = stored as SearchPreferencesState;
      return { viewType, searchScope, isFiltersOpen };
    },
  }),
);

type AccountSearch = Pick<SearchPreferencesState, 'searchHistory' | 'lastSearch'>;

let accountKey: string | undefined;
let accountLoad = 0;

export async function loadAccountSearch(userId: string | null) {
  const load = ++accountLoad;
  const key = userId ? `search-account:${userId}` : undefined;
  accountKey = undefined;
  useSearchPreferencesStore.setState({
    searchHistory: [],
    lastSearch: null,
    accountReady: !key,
  });
  if (!key) return;

  const stored = await Promise.resolve(idbStorage?.getItem(key)).catch(() => null);
  if (load !== accountLoad) return;

  const account = stored?.state as AccountSearch | undefined;
  useSearchPreferencesStore.setState({
    searchHistory: account?.searchHistory ?? [],
    lastSearch: account?.lastSearch ?? null,
    accountReady: true,
  });
  accountKey = key;
}

useSearchPreferencesStore.subscribe((state, previous) => {
  if (
    accountKey &&
    (state.searchHistory !== previous.searchHistory || state.lastSearch !== previous.lastSearch)
  ) {
    void Promise.resolve(
      idbStorage?.setItem(accountKey, {
        state: { searchHistory: state.searchHistory, lastSearch: state.lastSearch },
      }),
    ).catch(() => {});
  }
});
