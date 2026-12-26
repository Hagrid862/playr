import { IQuery } from '@nestjs/cqrs';
import type { LibraryListSort } from '@repo/contracts';

export class GetLibraryAlbumsQuery implements IQuery {
  constructor(
    public readonly userId: string,
    public readonly page: number,
    public readonly limit: number,
    public readonly genreId?: string,
    public readonly sort: LibraryListSort = {},
    public readonly artistId?: string,
  ) {}
}
