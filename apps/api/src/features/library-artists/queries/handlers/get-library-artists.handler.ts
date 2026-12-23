import { buildLibraryListOrderBy } from '@/common/library-list-order-by';
import { LibraryArtistRepository } from '@/shared/repositories/library-artist.repository';
import { LibraryRepository } from '@/shared/repositories/library.repository';
import { PreconditionFailedException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetLibraryArtistsResponseDto } from '@repo/contracts';
import { Prisma } from '@repo/db';
import { GetLibraryArtistsQuery } from '../impl/get-library-artists.query';

const LIBRARY_ARTIST_LIST_INCLUDE = {
  artist: {
    include: {
      avatar: true,
      banner: true,
      genres: { include: { genre: true } },
    },
  },
} satisfies Prisma.LibraryArtistInclude;

/**
 * An artist has a genre when it is set on them, or on an album or a track of theirs that is in the
 * library. The latter is what people can actually set today.
 */
function artistHasGenre(genreId: string, libraryId: string): Prisma.ArtistWhereInput {
  const genres = { some: { genreId } };
  const inLibrary = { some: { libraryId, deletedAt: null } };
  return {
    OR: [
      { genres },
      { albums: { some: { deletedAt: null, genres, libraryAlbums: inLibrary } } },
      { tracks: { some: { deletedAt: null, genres, libraryTracks: inLibrary } } },
    ],
  };
}

@QueryHandler(GetLibraryArtistsQuery)
export class GetLibraryArtistsHandler implements IQueryHandler<GetLibraryArtistsQuery> {
  constructor(
    private readonly libraryRepository: LibraryRepository,
    private readonly libraryArtistRepository: LibraryArtistRepository,
  ) {}

  async execute(query: GetLibraryArtistsQuery): Promise<GetLibraryArtistsResponseDto['data']> {
    const { userId, page, limit, sort, genreId } = query;

    const library = await this.libraryRepository.getByUserId(userId);

    if (!library) {
      throw new PreconditionFailedException('User library not found');
    }

    const where: Prisma.LibraryArtistWhereInput = { libraryId: library.id };
    if (genreId) {
      where.artist = artistHasGenre(genreId, library.id);
    }

    const include = LIBRARY_ARTIST_LIST_INCLUDE;
    const { sortBy, sortOrder } = sort;
    const getItems = async () => {
      if (sortBy === 'name' && sortOrder) {
        const ids = await this.libraryArtistRepository.getSortedPageIds({
          ids: await this.libraryArtistRepository.listIds(where),
          sortOrder,
          page,
          limit,
        });
        return this.libraryArtistRepository.findManyByIdsOrdered(ids, { include });
      }
      return this.libraryArtistRepository.getPaginated(
        page,
        limit,
        where,
        buildLibraryListOrderBy({ sortOrder }),
        { include },
      );
    };

    const [items, total] = await Promise.all([
      getItems(),
      this.libraryArtistRepository.count(where),
    ]);

    return {
      items,
      total,
      page,
      limit,
    };
  }
}
