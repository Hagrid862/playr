import {
  LibraryAlbumListSortBySchema,
  LibraryArtistListSortBySchema,
  LibraryListSortOrderSchema,
  LibraryTrackListSortBySchema,
  type LibraryAlbumListSortBy,
  type LibraryArtistListSortBy,
  type LibraryListSortOrder,
  type LibraryTrackListSortBy,
} from '@repo/contracts';

/** What the URL of a library list carries. A missing field means the list's default. */
export type LibraryListSearch<SortBy extends string> = {
  sort?: SortBy;
  order?: LibraryListSortOrder;
  genre?: string;
  artist?: string;
};

export type AlbumsListSearch = LibraryListSearch<LibraryAlbumListSortBy>;
export type ArtistsListSearch = Omit<LibraryListSearch<LibraryArtistListSortBy>, 'artist'>;
export type SongsListSearch = LibraryListSearch<LibraryTrackListSortBy>;

/** The direction a field starts in: dates and years newest first, names from A. */
export function defaultSortOrder(sort: string): LibraryListSortOrder {
  return sort === 'addedAt' || sort === 'year' ? 'desc' : 'asc';
}

function readId(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/** Keeps the fields that are valid. A bad or stale URL never breaks the page. */
function readSearch<SortBy extends string>(
  raw: Record<string, unknown>,
  sortSchema: { safeParse: (value: unknown) => { success: boolean; data?: SortBy } },
): LibraryListSearch<SortBy> {
  const search: LibraryListSearch<SortBy> = {};
  const sort = sortSchema.safeParse(raw.sort);
  if (sort.success && sort.data) {
    const order = LibraryListSortOrderSchema.safeParse(raw.order);
    search.sort = sort.data;
    search.order = order.success ? order.data : defaultSortOrder(sort.data);
  }
  const genre = readId(raw.genre);
  if (genre) search.genre = genre;
  const artist = readId(raw.artist);
  if (artist) search.artist = artist;
  return search;
}

export function validateAlbumsSearch(raw: Record<string, unknown>): AlbumsListSearch {
  return readSearch<LibraryAlbumListSortBy>(raw, LibraryAlbumListSortBySchema);
}

export function validateArtistsSearch(raw: Record<string, unknown>): ArtistsListSearch {
  const search = readSearch<LibraryArtistListSortBy>(raw, LibraryArtistListSortBySchema);
  delete search.artist;
  return search;
}

export function validateSongsSearch(raw: Record<string, unknown>): SongsListSearch {
  return readSearch<LibraryTrackListSortBy>(raw, LibraryTrackListSortBySchema);
}

/** `search` sorted by `sort`; the list's default sort is left out of the URL. */
export function withSort<T extends { sort?: string; order?: LibraryListSortOrder }>(
  search: T,
  sort: NonNullable<T['sort']>,
  order: LibraryListSortOrder,
  defaultSort: NonNullable<T['sort']>,
): T {
  const isDefault = sort === defaultSort && order === defaultSortOrder(defaultSort);
  return { ...search, sort: isDefault ? undefined : sort, order: isDefault ? undefined : order };
}
