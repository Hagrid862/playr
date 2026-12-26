import { PlaybackGateway } from '@/features/playback/playback.gateway';
import { PlaybackStatePersistenceService } from '@/features/playback/services/playback-state-persistence.service';
import { AlbumRepository } from '@/shared/repositories/album.repository';
import { LibraryRepository } from '@/shared/repositories/library.repository';
import { TrackRepository } from '@/shared/repositories/track.repository';
import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  PreconditionFailedException,
} from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AlbumSchema, ZodAlbum } from '@repo/contracts';
import { AlbumSystemKind } from '@repo/db';
import { DeleteLibraryAlbumCommand } from '../impl/delete-library-album.command';

@CommandHandler(DeleteLibraryAlbumCommand)
export class DeleteLibraryAlbumHandler implements ICommandHandler<DeleteLibraryAlbumCommand> {
  private readonly logger = new Logger(DeleteLibraryAlbumHandler.name);

  constructor(
    private readonly albumRepository: AlbumRepository,
    private readonly libraryRepository: LibraryRepository,
    private readonly trackRepository: TrackRepository,
    private readonly playbackStatePersistence: PlaybackStatePersistenceService,
    private readonly playbackGateway: PlaybackGateway,
  ) {}

  async execute(command: DeleteLibraryAlbumCommand): Promise<ZodAlbum> {
    const { id, userId, keepTracks } = command;

    const album = await this.albumRepository.getByIdForAlbumOwner(id, userId);

    if (!album) {
      throw new NotFoundException('Album not found or you do not have permission to delete it');
    }

    if (keepTracks && album.systemKind === AlbumSystemKind.unknown_bucket) {
      throw new BadRequestException(
        'Cannot delete the Unknown album while keeping its tracks. Turn off "Keep tracks" or delete tracks individually.',
      );
    }

    let deletedAlbum;
    if (keepTracks) {
      const library = await this.libraryRepository.getByUserId(userId);
      if (!library) {
        throw new PreconditionFailedException(`User library not found for userId: ${userId}`);
      }
      deletedAlbum = await this.albumRepository.softDeleteAlbumReassignTracksToUnknownBucket({
        userId,
        libraryId: library.id,
        sourceAlbumId: id,
      });
    } else {
      // Read first: the cascade hides them.
      const trackIds = (await this.trackRepository.listByAlbumId(id)).map((track) => track.id);
      deletedAlbum = await this.albumRepository.softDeleteCascade(id);
      await this.purgeFromPlayback(userId, trackIds);
    }

    const parsed = AlbumSchema.safeParse(deletedAlbum);

    if (!parsed.success) {
      throw new InternalServerErrorException('Failed to parse deleted album');
    }

    return parsed.data;
  }

  /** The album is gone either way, so a failure here is only logged. */
  private async purgeFromPlayback(userId: string, trackIds: string[]): Promise<void> {
    if (trackIds.length === 0) return;
    try {
      const purge = await this.playbackStatePersistence.purgeDeletedLibraryTracks(userId, trackIds);
      if (purge.kind === 'updated') {
        this.playbackGateway.emitPlaybackStateToUserRoom(userId, purge.state);
      } else if (purge.kind === 'removed') {
        this.playbackGateway.emitPlaybackSessionEndedToUserRoom(userId);
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.warn(
        `Playback purge after album delete failed for user ${userId}: ${err.message}`,
      );
    }
  }
}
