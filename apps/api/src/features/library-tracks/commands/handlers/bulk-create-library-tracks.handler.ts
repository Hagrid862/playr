import { AlbumRepository } from '@/shared/repositories/album.repository';
import { GenreRepository } from '@/shared/repositories/genre.repository';
import { LibraryTrackRepository } from '@/shared/repositories/library-track.repository';
import { LibraryRepository } from '@/shared/repositories/library.repository';
import { TrackRepository } from '@/shared/repositories/track.repository';
import { LibraryStorageQuotaService } from '@/shared/services/library-storage-quota.service';
import { UnitOfWorkService } from '@/shared/services/unit-of-work.service';
import {
  BadRequestException,
  InternalServerErrorException,
  PreconditionFailedException,
} from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { TrackSchema, ZodTrack } from '@repo/contracts';
import { Prisma, Visibility } from '@repo/db';
import { BulkCreateLibraryTracksCommand } from '../impl/bulk-create-library-tracks.command';

const REPEATABLE_TRACK_INCLUDE = {
  track: { include: { access: true, audioFiles: { where: { isOriginal: true } } } },
} satisfies Prisma.LibraryTrackInclude;

@CommandHandler(BulkCreateLibraryTracksCommand)
export class BulkCreateLibraryTracksHandler implements ICommandHandler<BulkCreateLibraryTracksCommand> {
  constructor(
    private readonly unitOfWork: UnitOfWorkService,
    private readonly libraryRepository: LibraryRepository,
    private readonly albumRepository: AlbumRepository,
    private readonly trackRepository: TrackRepository,
    private readonly libraryTrackRepository: LibraryTrackRepository,
    private readonly genreRepository: GenreRepository,
    private readonly storageQuotaService: LibraryStorageQuotaService,
  ) {}

  async execute(command: BulkCreateLibraryTracksCommand): Promise<{ tracks: ZodTrack[] }> {
    const { albumId, body, userId } = command;

    const library = await this.libraryRepository.getByUserId(userId);

    if (!library) {
      throw new PreconditionFailedException('User library not found');
    }

    const album = await this.albumRepository.getById(albumId);
    if (!album) {
      throw new PreconditionFailedException('Album not found');
    }

    const allGenreIds = body.tracks.flatMap((t) => t.genreIds ?? []);
    if (allGenreIds.length > 0) {
      const assignable = await this.genreRepository.areGenreIdsAssignableToLibrary(
        library.id,
        allGenreIds,
      );
      if (!assignable) {
        throw new BadRequestException(
          'One or more genres are invalid or not available to your library',
        );
      }
    }

    const existing = await this.matchExistingTracks(library.id, albumId, body.tracks, userId);
    await this.assertAudioFitsQuota(body.tracks, existing, userId);

    const tracks = await this.unitOfWork.runInTransaction(async () => {
      const created: ZodTrack[] = [];

      for (const [index, item] of body.tracks.entries()) {
        const match = existing.get(index);
        if (match) {
          created.push(this.parseTrack(match.track));
          continue;
        }

        const uniqueGenreIds =
          item.genreIds !== undefined ? [...new Set(item.genreIds)] : undefined;

        const track = await this.trackRepository.create({
          title: item.title,
          trackNumber: item.trackNumber,
          diskNumber: item.diskNumber,
          duration: 0, // will be calculated from the audio file
          explicit: item.explicit,
          visibility: Visibility.private,
          album: { connect: { id: albumId } },
          artists: { connect: item.artistIds.map((id) => ({ id })) },
          access: {
            create: {
              userId: userId,
              role: 'owner',
            },
          },
          ...(uniqueGenreIds && uniqueGenreIds.length > 0
            ? {
                genres: {
                  create: uniqueGenreIds.map((genreId) => ({
                    genre: { connect: { id: genreId } },
                  })),
                },
              }
            : {}),
        });

        await this.libraryTrackRepository.create({
          track: { connect: { id: track.id } },
          library: { connect: { id: library.id } },
        });

        created.push(this.parseTrack(track));
      }

      return created;
    });

    return { tracks };
  }

  private parseTrack(track: unknown): ZodTrack {
    const parsed = TrackSchema.safeParse(track);
    if (!parsed.success) {
      console.error(parsed.error);
      throw new InternalServerErrorException('Failed to parse track');
    }
    return parsed.data;
  }

  /**
   * An interrupted import can be sent again, so a track that an earlier attempt already
   * created is returned instead of a second copy. It is the same track when disc, number
   * and title agree and it either has no audio yet or has a file of the announced size.
   */
  private async matchExistingTracks(
    libraryId: string,
    albumId: string,
    items: BulkCreateLibraryTracksCommand['body']['tracks'],
    userId: string,
  ) {
    const links = await this.libraryTrackRepository.listByLibraryAndAlbum(libraryId, albumId, {
      include: REPEATABLE_TRACK_INCLUDE,
    });
    const candidates = (
      links as unknown as Prisma.LibraryTrackGetPayload<{
        include: typeof REPEATABLE_TRACK_INCLUDE;
      }>[]
    )
      .map((link) => link.track)
      .filter(
        (track) =>
          !track.deletedAt &&
          track.access.some((access) => access.userId === userId && access.role === 'owner'),
      );

    const matches = new Map<number, { track: unknown; hasAudio: boolean }>();
    const claimed = new Set<string>();

    items.forEach((item, index) => {
      const track = candidates.find(
        (candidate) =>
          !claimed.has(candidate.id) &&
          candidate.title === item.title &&
          candidate.trackNumber === item.trackNumber &&
          candidate.diskNumber === item.diskNumber &&
          (candidate.audioFiles.length === 0 ||
            candidate.audioFiles.some((audio) => audio.size === item.fileSize)),
      );
      if (track) {
        claimed.add(track.id);
        const { access, audioFiles, ...plain } = track;
        matches.set(index, { track: plain, hasAudio: audioFiles.length > 0 });
      }
    });

    return matches;
  }

  /** Refuses the whole batch up front, before any track exists without its audio. */
  private async assertAudioFitsQuota(
    items: BulkCreateLibraryTracksCommand['body']['tracks'],
    existing: Map<number, { hasAudio: boolean }>,
    userId: string,
  ): Promise<void> {
    const additionalBytes = items.reduce((total, item, index) => {
      if (!item.fileSize || existing.get(index)?.hasAudio) {
        return total;
      }
      const isLossless = /flac|wav/.test(item.fileType ?? '');
      return (
        total +
        item.fileSize +
        this.storageQuotaService.estimateReservedProcessedBytes(item.fileSize, isLossless)
      );
    }, 0);

    await this.storageQuotaService.assertCanAddBytes(userId, additionalBytes);
  }
}
