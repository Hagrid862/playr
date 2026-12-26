import { buildLibraryListOrderBy } from '@/common/library-list-order-by';
import { LibraryAlbumRepository } from '@/shared/repositories/library-album.repository';
import { LibraryRepository } from '@/shared/repositories/library.repository';
import { PreconditionFailedException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetLibraryAlbumsResponse } from '@repo/contracts';
import { Prisma } from '@repo/db';
import { GetLibraryAlbumsQuery } from '../impl/get-library-albums.query';

const LIBRARY_ALBUM_LIST_INCLUDE = {
  album: {
    include: {
      cover: true,
      artists: { where: { deletedAt: null } },
      genres: { include: { genre: true } },
    },
  },
} satisfies Prisma.LibraryAlbumInclude;

@QueryHandler(GetLibraryAlbumsQuery)
export class GetLibraryAlbumsHandler implements IQueryHandler<GetLibraryAlbumsQuery> {
  constructor(
    private readonly libraryRepository: LibraryRepository,
    private readonly libraryAlbumRepository: LibraryAlbumRepository,
  ) {}

  async execute(query: GetLibraryAlbumsQuery): Promise<GetLibraryAlbumsResponse['data']> {
    const { userId, page, limit, genreId, sort, artistId } = query;

    const library = await this.libraryRepository.getByUserId(userId);

    if (!library) {
      throw new PreconditionFailedException(`User library not found for userId: ${userId}`);
    }

    const where: Prisma.LibraryAlbumWhereInput = { libraryId: library.id };
    if (genreId || artistId) {
      where.album = {
        ...(genreId ? { genres: { some: { genreId } } } : {}),
        ...(artistId ? { artists: { some: { id: artistId, deletedAt: null } } } : {}),
      };
    }

    const include = LIBRARY_ALBUM_LIST_INCLUDE;
    const { sortBy, sortOrder } = sort;
    const getItems = async () => {
      if (sortOrder && (sortBy === 'name' || sortBy === 'artist' || sortBy === 'year')) {
        const ids = await this.libraryAlbumRepository.getSortedPageIds({
          ids: await this.libraryAlbumRepository.listIds(where),
          sortBy,
          sortOrder,
          page,
          limit,
        });
        return this.libraryAlbumRepository.findManyByIdsOrdered(ids, { include });
      }
      return this.libraryAlbumRepository.getPaginated(
        page,
        limit,
        where,
        // The unknown album bucket is not an album anyone added, so it goes last.
        [{ album: { systemKind: 'asc' } }, ...buildLibraryListOrderBy({ sortOrder })],
        { include },
      );
    };

    const [items, total] = await Promise.all([
      getItems(),
      this.libraryAlbumRepository.count(where),
    ]);

    return {
      items,
      total,
      page,
      limit,
    };
  }
}
