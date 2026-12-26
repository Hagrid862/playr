import { PlaybackGateway } from '@/features/playback/playback.gateway';
import { PlaybackStatePersistenceService } from '@/features/playback/services/playback-state-persistence.service';
import { AlbumRepository } from '@/shared/repositories/album.repository';
import { LibraryRepository } from '@/shared/repositories/library.repository';
import { TrackRepository } from '@/shared/repositories/track.repository';
import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
  PreconditionFailedException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AlbumType, AlbumSystemKind, Visibility } from '@repo/db';
import { albumBuilder } from '@repo/testing/builders';
import { createMock, DeepMocked } from '@repo/testing/nestjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeleteLibraryAlbumCommand } from '../impl/delete-library-album.command';
import { DeleteLibraryAlbumHandler } from './delete-library-album.handler';

describe('DeleteLibraryAlbumHandler', () => {
  let handler: DeleteLibraryAlbumHandler;
  let albumRepository: DeepMocked<AlbumRepository>;
  let libraryRepository: DeepMocked<LibraryRepository>;
  let trackRepository: DeepMocked<TrackRepository>;
  let playbackStatePersistence: DeepMocked<PlaybackStatePersistenceService>;
  let playbackGateway: DeepMocked<PlaybackGateway>;

  const mockUserId = 'user-123';
  const mockAlbumId = 'album-123';
  const mockAlbum = albumBuilder({
    id: mockAlbumId,
    name: 'Test Album',
    description: 'Test Description',
    type: AlbumType.album,
    totalTracks: 10,
    totalDuration: 3000,
    releaseDate: new Date(),
    coverId: null,
    visibility: Visibility.public,
    systemKind: AlbumSystemKind.none,
  });

  beforeEach(async () => {
    albumRepository = createMock<AlbumRepository>();
    libraryRepository = createMock<LibraryRepository>();
    trackRepository = createMock<TrackRepository>();
    playbackStatePersistence = createMock<PlaybackStatePersistenceService>();
    playbackGateway = createMock<PlaybackGateway>();
    trackRepository.listByAlbumId.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DeleteLibraryAlbumHandler,
        { provide: AlbumRepository, useValue: albumRepository },
        { provide: LibraryRepository, useValue: libraryRepository },
        { provide: TrackRepository, useValue: trackRepository },
        { provide: PlaybackStatePersistenceService, useValue: playbackStatePersistence },
        { provide: PlaybackGateway, useValue: playbackGateway },
      ],
    }).compile();

    handler = module.get<DeleteLibraryAlbumHandler>(DeleteLibraryAlbumHandler);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should soft-delete album and tracks when keepTracks is false', async () => {
    const command = new DeleteLibraryAlbumCommand(mockAlbumId, mockUserId, false);
    const mockDeletedAlbum = { ...mockAlbum, deletedAt: new Date() };

    albumRepository.getByIdForAlbumOwner.mockResolvedValue(mockAlbum);
    albumRepository.softDeleteCascade.mockResolvedValue(mockDeletedAlbum);

    const result = await handler.execute(command);

    expect(result).toEqual(mockDeletedAlbum);
    expect(albumRepository.softDeleteCascade).toHaveBeenCalledWith(mockAlbumId);
    expect(albumRepository.softDeleteAlbumReassignTracksToUnknownBucket).not.toHaveBeenCalled();
    expect(libraryRepository.getByUserId).not.toHaveBeenCalled();
  });

  it('should take the deleted tracks out of playback', async () => {
    const state = { version: 2 } as any;
    albumRepository.getByIdForAlbumOwner.mockResolvedValue(mockAlbum);
    albumRepository.softDeleteCascade.mockResolvedValue({ ...mockAlbum, deletedAt: new Date() });
    trackRepository.listByAlbumId.mockResolvedValue([{ id: 't1' }, { id: 't2' }] as any);
    playbackStatePersistence.purgeDeletedLibraryTracks.mockResolvedValue({
      kind: 'updated',
      state,
    });

    await handler.execute(new DeleteLibraryAlbumCommand(mockAlbumId, mockUserId, false));

    expect(playbackStatePersistence.purgeDeletedLibraryTracks).toHaveBeenCalledWith(mockUserId, [
      't1',
      't2',
    ]);
    expect(playbackGateway.emitPlaybackStateToUserRoom).toHaveBeenCalledWith(mockUserId, state);
  });

  it('should still delete the album when playback cannot be updated', async () => {
    const deleted = { ...mockAlbum, deletedAt: new Date() };
    albumRepository.getByIdForAlbumOwner.mockResolvedValue(mockAlbum);
    albumRepository.softDeleteCascade.mockResolvedValue(deleted);
    trackRepository.listByAlbumId.mockResolvedValue([{ id: 't1' }] as any);
    playbackStatePersistence.purgeDeletedLibraryTracks.mockRejectedValue(new Error('redis down'));

    await expect(
      handler.execute(new DeleteLibraryAlbumCommand(mockAlbumId, mockUserId, false)),
    ).resolves.toEqual(deleted);
  });

  it('should reassign tracks when keepTracks is true', async () => {
    const command = new DeleteLibraryAlbumCommand(mockAlbumId, mockUserId, true);
    const mockDeletedAlbum = { ...mockAlbum, deletedAt: new Date() };

    albumRepository.getByIdForAlbumOwner.mockResolvedValue(mockAlbum);
    libraryRepository.getByUserId.mockResolvedValue({ id: 'library-1', userId: mockUserId } as any);
    albumRepository.softDeleteAlbumReassignTracksToUnknownBucket.mockResolvedValue(
      mockDeletedAlbum,
    );

    const result = await handler.execute(command);

    expect(result).toEqual(mockDeletedAlbum);
    expect(albumRepository.softDeleteAlbumReassignTracksToUnknownBucket).toHaveBeenCalledWith({
      userId: mockUserId,
      libraryId: 'library-1',
      sourceAlbumId: mockAlbumId,
    });
    expect(albumRepository.softDeleteCascade).not.toHaveBeenCalled();
  });

  it('should throw BadRequestException when keepTracks on unknown_bucket album', async () => {
    const unknownAlbum = albumBuilder({
      id: mockAlbumId,
      systemKind: AlbumSystemKind.unknown_bucket,
    });
    const command = new DeleteLibraryAlbumCommand(mockAlbumId, mockUserId, true);
    albumRepository.getByIdForAlbumOwner.mockResolvedValue(unknownAlbum);

    await expect(handler.execute(command)).rejects.toThrow(BadRequestException);
    expect(albumRepository.softDeleteAlbumReassignTracksToUnknownBucket).not.toHaveBeenCalled();
  });

  it('should throw PreconditionFailedException when keepTracks and no library', async () => {
    const command = new DeleteLibraryAlbumCommand(mockAlbumId, mockUserId, true);
    albumRepository.getByIdForAlbumOwner.mockResolvedValue(mockAlbum);
    libraryRepository.getByUserId.mockResolvedValue(null);

    await expect(handler.execute(command)).rejects.toThrow(PreconditionFailedException);
  });

  it('should throw NotFoundException if album is missing or permission denied', async () => {
    const command = new DeleteLibraryAlbumCommand(mockAlbumId, mockUserId, false);
    albumRepository.getByIdForAlbumOwner.mockResolvedValue(null);

    await expect(handler.execute(command)).rejects.toThrow(NotFoundException);
  });

  it('should throw InternalServerErrorException if parsing fails', async () => {
    const command = new DeleteLibraryAlbumCommand(mockAlbumId, mockUserId, false);
    albumRepository.getByIdForAlbumOwner.mockResolvedValue(mockAlbum);
    albumRepository.softDeleteCascade.mockResolvedValue({ invalid: 'data' } as any);

    await expect(handler.execute(command)).rejects.toThrow(InternalServerErrorException);
  });
});
