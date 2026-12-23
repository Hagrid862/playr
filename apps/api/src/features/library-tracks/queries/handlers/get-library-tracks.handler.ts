import { LibraryTrackRepository } from '@/shared/repositories/library-track.repository';
import { LibraryRepository } from '@/shared/repositories/library.repository';
import { PreconditionFailedException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetLibraryTracksResponse, type ZodTrack } from '@repo/contracts';
import { Prisma } from '@repo/db';
import { GetLibraryTracksQuery } from '../impl/get-library-tracks.query';
import {
  buildGetLibraryTracksOrderBy,
  type PrismaTrackSortBy,
} from './get-library-tracks.order-by';

const LIBRARY_TRACK_WITH_TRACK_INCLUDE = {
  track: {
    include: {
      artists: true,
      album: {
        include: {
          cover: true,
        },
      },
      genres: { include: { genre: true } },
    },
  },
} satisfies Prisma.LibraryTrackInclude;

@QueryHandler(GetLibraryTracksQuery)
export class GetLibraryTracksHandler implements IQueryHandler<GetLibraryTracksQuery> {
  constructor(
    private readonly libraryRepository: LibraryRepository,
    private readonly libraryTrackRepository: LibraryTrackRepository,
  ) {}

  async execute(query: GetLibraryTracksQuery): Promise<GetLibraryTracksResponse['data']> {
    const { userId, page, limit, albumId, genreId, sortBy, sortOrder, artistId } = query;

    const library = await this.libraryRepository.getByUserId(userId);

    if (!library) {
      throw new PreconditionFailedException(`User library not found for userId: ${userId}`);
    }

    const where: Prisma.LibraryTrackWhereInput = {
      libraryId: library.id,
      track: {
        ...(albumId ? { albumId } : {}),
        ...(genreId ? { genres: { some: { genreId } } } : {}),
        ...(artistId ? { artists: { some: { id: artistId } } } : {}),
      },
    };

    // An artist's page plays these rows, so it needs to know which of them have audio.
    const include = artistId
      ? {
          track: {
            include: { ...LIBRARY_TRACK_WITH_TRACK_INCLUDE.track.include, audioFiles: true },
          },
        }
      : LIBRARY_TRACK_WITH_TRACK_INCLUDE;

    const getItems = async () => {
      if (
        sortOrder &&
        (sortBy === 'title' || sortBy === 'artist' || sortBy === 'album' || sortBy === 'year')
      ) {
        const ids = await this.libraryTrackRepository.getSortedPageIds({
          ids: await this.libraryTrackRepository.listIds(where),
          sortBy,
          sortOrder,
          page,
          limit,
        });
        return this.libraryTrackRepository.findManyByIdsOrdered(ids, { include });
      }
      return this.libraryTrackRepository.getPaginated(
        page,
        limit,
        where,
        buildGetLibraryTracksOrderBy(sortBy as PrismaTrackSortBy | undefined, sortOrder),
        { include },
      );
    };

    const [items, total] = await Promise.all([
      getItems(),
      this.libraryTrackRepository.count(where),
    ]);

    return {
      items: (items as unknown as { track: ZodTrack }[]).map((lt) => lt.track),
      total,
      page,
      limit,
    };
  }
}
