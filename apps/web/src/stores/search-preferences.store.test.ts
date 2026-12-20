import { SearchQuerySchema } from '@repo/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { idbStorage } from './idb-storage';
import { loadAccountSearch, useSearchPreferencesStore } from './search-preferences.store';

vi.mock('./idb-storage', () => {
  const values = new Map<string, unknown>();
  return {
    idbStorage: {
      getItem: vi.fn(async (key: string) => values.get(key) ?? null),
      setItem: vi.fn(async (key: string, value: unknown) => {
        values.set(key, value);
      }),
      removeItem: vi.fn(async (key: string) => {
        values.delete(key);
      }),
    },
  };
});

describe('SearchPreferencesStore', () => {
  beforeEach(async () => {
    await loadAccountSearch(null);
    useSearchPreferencesStore.getState().clearHistory();
    useSearchPreferencesStore.getState().setViewType('grid');
    useSearchPreferencesStore.getState().setSearchScope('all');
  });

  it('should have initial state', () => {
    const store = useSearchPreferencesStore.getState();
    expect(store.viewType).toBe('grid');
    expect(store.searchScope).toBe('all');
    expect(store.searchHistory).toEqual([]);
  });

  it('should update viewType', () => {
    useSearchPreferencesStore.getState().setViewType('row');
    expect(useSearchPreferencesStore.getState().viewType).toBe('row');
  });

  it('should update searchScope', () => {
    useSearchPreferencesStore.getState().setSearchScope('library');
    expect(useSearchPreferencesStore.getState().searchScope).toBe('library');
  });

  it('should add search to history', () => {
    const store = useSearchPreferencesStore.getState();
    store.addSearchToHistory('query1');
    expect(useSearchPreferencesStore.getState().searchHistory).toEqual(['query1']);

    store.addSearchToHistory('query2');
    expect(useSearchPreferencesStore.getState().searchHistory).toEqual(['query2', 'query1']);
  });

  it('should not add duplicate search queries to history', () => {
    const store = useSearchPreferencesStore.getState();
    store.addSearchToHistory('query1');
    store.addSearchToHistory('query1');
    expect(useSearchPreferencesStore.getState().searchHistory).toEqual(['query1']);
  });

  it('should maintain max 10 items in search history', () => {
    const store = useSearchPreferencesStore.getState();
    for (let i = 0; i < 15; i++) {
      store.addSearchToHistory(`query${i}`);
    }
    const searchHistory = useSearchPreferencesStore.getState().searchHistory;
    expect(searchHistory).toHaveLength(10);
    expect(searchHistory[0]).toBe('query14');
  });

  it('should clear history', () => {
    const store = useSearchPreferencesStore.getState();
    store.addSearchToHistory('query1');
    store.clearHistory();
    expect(useSearchPreferencesStore.getState().searchHistory).toEqual([]);
  });

  it('discards legacy shared search data and keeps the view preference', async () => {
    await idbStorage!.setItem('search-preferences-storage', {
      version: 0,
      state: {
        searchHistory: ['legacy private query'],
        lastSearch: { query: 'legacy' },
        viewType: 'row',
        searchScope: 'all',
        isFiltersOpen: false,
      },
    });

    await useSearchPreferencesStore.persist.rehydrate();

    const { searchHistory, lastSearch, viewType } = useSearchPreferencesStore.getState();
    expect(searchHistory).toEqual([]);
    expect(lastSearch).toBeNull();
    expect(viewType).toBe('row');
    expect((await idbStorage!.getItem('search-preferences-storage'))?.state).not.toHaveProperty(
      'searchHistory',
    );
  });

  it('restores search history and the last query only for the owning account', async () => {
    await loadAccountSearch('owner');
    const { addSearchToHistory, setLastSearch } = useSearchPreferencesStore.getState();
    addSearchToHistory('private album');
    setLastSearch(SearchQuerySchema.parse({ query: 'private album' }));
    await loadAccountSearch(null);
    await loadAccountSearch('other');

    expect(useSearchPreferencesStore.getState()).toMatchObject({
      searchHistory: [],
      lastSearch: null,
    });

    await loadAccountSearch('owner');
    expect(useSearchPreferencesStore.getState()).toMatchObject({
      searchHistory: ['private album'],
      lastSearch: { query: 'private album' },
    });
  });

  it('ignores a late IndexedDB read from the previous account', async () => {
    const lateRead = Promise.withResolvers<{ state: unknown }>();
    vi.mocked(idbStorage!.getItem).mockImplementationOnce(() => lateRead.promise);
    const loading = loadAccountSearch('slow-account');

    await loadAccountSearch('new-account');
    lateRead.resolve({
      state: { searchHistory: ['old query'], lastSearch: { query: 'old query' } },
    });
    await loading;

    expect(useSearchPreferencesStore.getState()).toMatchObject({
      searchHistory: [],
      lastSearch: null,
    });
  });
});
