import { LibraryTrackRepository } from '@/shared/repositories/library-track.repository';
import { LibraryRepository } from '@/shared/repositories/library.repository';
import { PreconditionFailedException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetLibraryTracksResponse, type ZodTrackListItem } from '@repo/contracts';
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
      // Rows show and play by the state of the audio; the files stay behind.
      audioFiles: { select: { status: true } },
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
        return this.libraryTrackRepository.findManyByIdsOrdered(ids, {
          include: LIBRARY_TRACK_WITH_TRACK_INCLUDE,
        });
      }
      return this.libraryTrackRepository.getPaginated(
        page,
        limit,
        where,
        buildGetLibraryTracksOrderBy(sortBy as PrismaTrackSortBy | undefined, sortOrder),
        { include: LIBRARY_TRACK_WITH_TRACK_INCLUDE },
      );
    };

    const [items, total] = await Promise.all([
      getItems(),
      this.libraryTrackRepository.count(where),
    ]);

    return {
      items: (items as unknown as { track: ZodTrackListItem }[]).map((lt) => lt.track),
      total,
      page,
      limit,
    };
  }
}
