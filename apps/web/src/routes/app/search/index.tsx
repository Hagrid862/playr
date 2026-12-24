import { createFileRoute } from '@tanstack/react-router';
import {
  SearchQuerySchema,
  type SearchCategory,
  type SearchQuery,
  type SearchOrderByField,
} from '@repo/contracts';
import { useSearch } from '@/hooks/api/search/useSearch';
import { useLibrarySearch } from '@/hooks/api/search/useLibrarySearch';
import {
  ClockCounterClockwiseIcon,
  MagnifyingGlassIcon,
  FunnelIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { SearchFilters } from '@/components/search/SearchFilters';
import { SearchPagination } from '@/components/search/SearchPagination';
import { SearchResults } from '@/components/search/SearchResults';
import { SortControl, type SortDirection } from '@/components/search/SortControl';
import { ViewToggle } from '@/components/search/ViewToggle';
import {
  countActiveFilters,
  defaultSortDirection,
  SEARCH_SORT_OPTIONS,
} from '@/lib/search/search-options';
import type { SearchResultsResponse } from '@repo/contracts';
import { useAuthStore } from '@/stores/auth.store';
import { useSearchPreferencesStore } from '@/stores/search-preferences.store';
import { Skeleton } from '@/components/ui/skeleton';
import { SearchCategoryFilters } from '@/components/search/SearchCategoryFilters';
import { SubHeader } from '@/components/app/SubHeader';
import { SearchInput } from '@/components/search/SearchInput';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils.ts';
import { usePlayerStore } from '@/stores/player-store/player.store.ts';

export const Route = createFileRoute('/app/search/')({
  component: SearchPage,
  staticData: {
    title: 'Search',
    description: 'Explore Playr',
  },
});

function SearchPage() {
  const rawSearch = Route.useSearch();
  let search: SearchQuery;
  const parsed = SearchQuerySchema.safeParse(rawSearch);
  if (parsed.success) {
    search = parsed.data;
  } else {
    try {
      const cleaned = Object.fromEntries(
        Object.entries(rawSearch || {}).filter(([, v]) => v !== '' && v !== undefined),
      );
      const reparsed = SearchQuerySchema.safeParse(cleaned);
      if (reparsed.success) search = reparsed.data as SearchQuery;
      else search = {} as SearchQuery;
    } catch {
      search = {} as SearchQuery;
    }
  }
  const navigate = Route.useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const {
    viewType,
    setViewType,
    accountReady,
    searchHistory,
    addSearchToHistory,
    clearHistory,
    setLastSearch,
    lastSearch,
  } = useSearchPreferencesStore();

  useEffect(() => {
    if (!isAuthenticated || !accountReady) return;
    const searchString = JSON.stringify(search);
    const lastSearchString = JSON.stringify(lastSearch);

    if (searchString === lastSearchString) return;

    if (search.query) {
      addSearchToHistory(search.query);
      setLastSearch(search);
    } else if (lastSearch !== null) {
      setLastSearch(null);
    }
  }, [isAuthenticated, accountReady, search, lastSearch, addSearchToHistory, setLastSearch]);

  const isLibrarySearch = search.filters?.visibility === 'private';
  const globalResults = useSearch(search, { enabled: !isLibrarySearch && !!search.query });
  const libraryResults = useLibrarySearch(search, { enabled: isLibrarySearch && !!search.query });
  const { isPlayerExpanded } = usePlayerStore();
  // Below the header's desktop layout, which has the field itself.
  const isNarrow = useMediaQuery('(max-width: 767px)');
  const searchField = isNarrow ? (
    <div className="px-4">
      <SearchInput />
    </div>
  ) : null;

  const { data: response, isLoading, error } = isLibrarySearch ? libraryResults : globalResults;
  const data = (response as SearchResultsResponse)?.data;
  const page = search.page ?? 1;
  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;

  if (!search.query || search.query.trim() === '') {
    return (
      <div className="flex flex-col h-full w-full">
        <SubHeader title="Search" />
        {searchField}
        <div className="flex-1 p-4 min-h-[60vh]">
          {searchHistory.length > 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-6">
              <div className="w-full max-w-md">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="heading-group text-muted-foreground">Recent Searches</h2>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearHistory}
                    className="text-xs text-muted-foreground pointer-coarse:h-11"
                  >
                    Clear All
                  </Button>
                </div>
                <div className="flex flex-col gap-1">
                  {searchHistory.map((item) => (
                    <button
                      key={item}
                      onClick={() => navigate({ search: { query: item, page: 1 } })}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-surface/40 transition-colors text-left w-full text-sm pointer-coarse:min-h-11"
                    >
                      <ClockCounterClockwiseIcon className="text-muted-foreground w-4 h-4" />
                      <span className="text-foreground">{item}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              <MagnifyingGlassIcon className="w-6 h-6 mr-2 max-md:hidden" />
              Start searching...
            </div>
          )}
        </div>
      </div>
    );
  }

  const toggleCategory = (category: string) => {
    navigate({
      search: (prev: SearchQuery) => {
        const categories = (prev.filters?.categories ?? []) as SearchCategory[];
        const newCategories = categories.includes(category as SearchCategory)
          ? categories.filter((c) => c !== (category as SearchCategory))
          : [...categories, category as SearchCategory];

        return {
          ...prev,
          filters: {
            ...prev.filters,
            categories: newCategories.length > 0 ? newCategories : undefined,
          },
          page: 1,
        } as SearchQuery;
      },
    });
  };

  const sortField = search.orderBy?.field ?? 'relevance';
  const sortDirection = search.orderBy?.direction ?? defaultSortDirection(sortField);
  const setSort = (field: SearchOrderByField, direction: SortDirection) => {
    navigate({
      search: (prev: SearchQuery) =>
        ({ ...prev, orderBy: { field, direction }, page: 1 }) as SearchQuery,
    });
  };
  const sortProps = {
    options: SEARCH_SORT_OPTIONS,
    value: sortField,
    direction: sortDirection,
    onValueChange: (field: SearchOrderByField) => setSort(field, defaultSortDirection(field)),
    onDirectionChange: (direction: SortDirection) => setSort(sortField, direction),
  };

  const activeFilterCount = countActiveFilters(search.filters);
  /** Drops every filter but keeps the search scope (library or public). */
  const clearFilters = () => {
    navigate({
      search: (prev: SearchQuery) =>
        ({
          ...prev,
          page: 1,
          filters: prev.filters?.visibility ? { visibility: prev.filters.visibility } : undefined,
        }) as SearchQuery,
    });
  };
  // An empty result list offers "Clear search" itself.
  const hasNoResults = !isLoading && !error && (data?.results.length ?? 0) === 0;
  const clearSearch = () => {
    navigate({ search: {} as SearchQuery });
  };

  return (
    <div className="flex flex-col h-full w-full">
      <SubHeader
        title="Search"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2 md:pb-2">
            <Dialog>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1.5 pointer-coarse:h-11"
                >
                  <FunnelIcon size={14} />
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-xl max-h-[85vh] flex flex-col p-0 gap-0">
                <DialogHeader className="px-6 pt-6 pb-4 shrink-0 border-b border-foreground/5">
                  <DialogTitle>Search Filters</DialogTitle>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto p-6 space-y-8 touch-pan-y">
                  <div className={cn('space-y-8', !isPlayerExpanded ? 'pb-48' : 'pb-8')}>
                    <div className="space-y-4">
                      <h4 className="heading-group text-muted-foreground">Categories</h4>
                      <SearchCategoryFilters
                        selectedCategories={(search.filters?.categories as SearchCategory[]) ?? []}
                        onToggle={toggleCategory}
                        className="flex flex-wrap gap-2"
                      />
                    </div>

                    <div className="pt-6 border-t border-foreground/5 space-y-4">
                      <h4 className="heading-group text-muted-foreground">Additional Filters</h4>
                      <SearchFilters search={search} navigate={navigate} />
                    </div>

                    {activeFilterCount > 0 ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="pointer-coarse:h-11"
                        onClick={clearFilters}
                      >
                        Clear filters
                      </Button>
                    ) : null}

                    <div className="md:hidden pt-6 border-t border-foreground/5 space-y-4">
                      <h4 className="heading-group text-muted-foreground">Sort</h4>
                      <SortControl {...sortProps} triggerClassName="flex-1 w-full" />
                    </div>
                  </div>
                </div>
              </DialogContent>
            </Dialog>

            <div className="h-4 w-px bg-foreground/10 mx-1 hidden md:block" />

            <SearchCategoryFilters
              selectedCategories={(search.filters?.categories as SearchCategory[]) ?? []}
              onToggle={toggleCategory}
              className="hidden md:flex items-center gap-2"
            />

            <div className="hidden md:flex items-center gap-2 ml-auto">
              <ViewToggle value={viewType} onChange={setViewType} className="hidden sm:flex" />

              <div className="h-4 w-px bg-foreground/10 mx-1 hidden sm:block" />

              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap hidden md:inline">
                Sort
              </span>
              <SortControl {...sortProps} triggerClassName="w-28" />
            </div>
          </div>
        }
      />
      {searchField}
      <div className="flex-1 p-4 flex flex-col gap-4">
        <div className="flex min-h-7 items-center justify-between gap-3 pointer-coarse:min-h-11">
          <p className="min-w-0 truncate text-sm text-muted-foreground">
            Results for <span className="font-medium text-foreground">“{search.query}”</span>
          </p>
          {hasNoResults ? null : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="shrink-0 gap-1.5 text-xs text-muted-foreground pointer-coarse:h-11"
              onClick={clearSearch}
            >
              <XIcon size={14} />
              Clear search
            </Button>
          )}
        </div>
        <div className="flex-1">
          {isLoading ? (
            viewType === 'grid' ? (
              <div className="grid grid-cols-3 lg:grid-cols-6 gap-2">
                {[...Array(12)].map((_, i) => (
                  <div key={i} className="flex flex-col gap-3 p-4 bg-surface/50 rounded-xl">
                    <Skeleton className="w-full aspect-square rounded-xl" />
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="flex items-center gap-4 p-4 bg-surface/50 rounded-xl">
                    <Skeleton className="h-16 w-16 rounded-lg shrink-0" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-5 w-1/4" />
                      <Skeleton className="h-4 w-1/6" />
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : error ? (
            <div className="p-8 text-center border border-foreground/5 rounded-xl bg-surface/20">
              <p className="text-destructive font-medium">Failed to load search results</p>
              <p className="text-sm text-muted-foreground mt-1">{error.message}</p>
            </div>
          ) : (
            <SearchResults
              data={data}
              viewType={viewType}
              isLibrarySearch={isLibrarySearch}
              showTopResult={page === 1}
              query={search.query}
              highlightBestMatch={sortField === 'relevance' && sortDirection === 'desc'}
              onClearSearch={clearSearch}
              onClearFilters={activeFilterCount > 0 ? clearFilters : undefined}
            />
          )}
        </div>
        <SearchPagination
          page={page}
          totalPages={totalPages}
          onPageChange={(nextPage) =>
            navigate({ search: (prev: SearchQuery) => ({ ...prev, page: nextPage }) })
          }
        />
      </div>
    </div>
  );
}
