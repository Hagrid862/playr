import { FilterPicker } from '@/components/library/FilterPicker';
import { useLibraryArtistsInfinite } from '@/hooks/api/library-artists/useLibraryArtistsInfinite';
import { useLibraryGenresInfinite } from '@/hooks/api/library-genres/useLibraryGenresInfinite';
import { useFetchAllPages } from '@/hooks/useFetchAllPages';
import { useState } from 'react';

interface LibraryFilterProps {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}

/** The choices are loaded once the filter is used, not with every visit to a list. */
function useFilterInUse(value: string | undefined) {
  const [opened, setOpened] = useState(false);
  return {
    inUse: opened || value !== undefined,
    onOpenChange: (open: boolean) => open && setOpened(true),
  };
}

export function GenreFilter({ value, onChange }: LibraryFilterProps) {
  const { inUse, onOpenChange } = useFilterInUse(value);
  const query = useLibraryGenresInfinite({ limit: 100, enabled: inUse });
  useFetchAllPages({
    hasNextPage: query.hasNextPage === true,
    isFetchingNextPage: query.isFetchingNextPage,
    isError: query.isError,
    fetchNextPage: query.fetchNextPage,
  });
  const options = query.data?.pages.flatMap((page) => page.data?.items ?? []) ?? [];

  return (
    <FilterPicker
      label="Genre"
      options={options}
      value={value}
      onChange={onChange}
      isLoading={inUse && query.isPending}
      isError={query.isError}
      onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
      onOpenChange={onOpenChange}
    />
  );
}

export function ArtistFilter({ value, onChange }: LibraryFilterProps) {
  const { inUse, onOpenChange } = useFilterInUse(value);
  const query = useLibraryArtistsInfinite({
    limit: 100,
    sortBy: 'name',
    sortOrder: 'asc',
    enabled: inUse,
  });
  useFetchAllPages({
    hasNextPage: query.hasNextPage === true,
    isFetchingNextPage: query.isFetchingNextPage,
    isError: query.isError,
    fetchNextPage: query.fetchNextPage,
  });
  const options =
    query.data?.pages
      .flatMap((page) => page.data?.items ?? [])
      .flatMap((item) => (item.artist ? [item.artist] : [])) ?? [];

  return (
    <FilterPicker
      label="Artist"
      options={options}
      value={value}
      onChange={onChange}
      isLoading={inUse && query.isPending}
      isError={query.isError}
      onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
      onOpenChange={onOpenChange}
    />
  );
}
