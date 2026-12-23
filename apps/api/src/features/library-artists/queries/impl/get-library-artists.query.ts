import type { LibraryArtistListSortBy, LibraryListSort } from '@repo/contracts';

export class GetLibraryArtistsQuery {
  constructor(
    public readonly userId: string,
    public readonly page: number,
    public readonly limit: number,
    public readonly sort: LibraryListSort<LibraryArtistListSortBy> = {},
    public readonly genreId?: string,
  ) {}
}
