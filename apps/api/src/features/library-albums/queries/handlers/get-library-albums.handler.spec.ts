import { LibraryAlbumRepository } from '@/shared/repositories/library-album.repository';
import { LibraryRepository } from '@/shared/repositories/library.repository';
import { PreconditionFailedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { libraryAlbumBuilder, libraryBuilder } from '@repo/testing/builders';
import { createMock, DeepMocked } from '@repo/testing/nestjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GetLibraryAlbumsQuery } from '../impl/get-library-albums.query';
import { GetLibraryAlbumsHandler } from './get-library-albums.handler';

describe('GetLibraryAlbumsHandler', () => {
  let handler: GetLibraryAlbumsHandler;
  let libraryRepository: DeepMocked<LibraryRepository>;
  let libraryAlbumRepository: DeepMocked<LibraryAlbumRepository>;

  const mockUserId = 'user-123';
  const mockLibraryId = 'library-123';
  const mockLibrary = libraryBuilder({ id: mockLibraryId, userId: mockUserId });
  const mockItems = [
    libraryAlbumBuilder({ id: 'album-1', libraryId: mockLibraryId }),
    libraryAlbumBuilder({ id: 'album-2', libraryId: mockLibraryId }),
  ];
  const mockTotal = 2;

  beforeEach(async () => {
    libraryRepository = createMock<LibraryRepository>();
    libraryAlbumRepository = createMock<LibraryAlbumRepository>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GetLibraryAlbumsHandler,
        { provide: LibraryRepository, useValue: libraryRepository },
        { provide: LibraryAlbumRepository, useValue: libraryAlbumRepository },
      ],
    }).compile();

    handler = module.get<GetLibraryAlbumsHandler>(GetLibraryAlbumsHandler);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should return library albums successfully', async () => {
    const query = new GetLibraryAlbumsQuery(mockUserId, 1, 10);

    libraryRepository.getByUserId.mockResolvedValue(mockLibrary);
    libraryAlbumRepository.getPaginated.mockResolvedValue(mockItems as any);
    libraryAlbumRepository.count.mockResolvedValue(mockTotal);

    const result = await handler.execute(query);

    expect(result.items).toEqual(mockItems);
    expect(result.total).toBe(mockTotal);
    expect(result.page).toBe(1);
    expect(result.limit).toBe(10);

    const baseWhere = { libraryId: mockLibraryId };
    expect(libraryAlbumRepository.getPaginated).toHaveBeenCalledWith(
      1,
      10,
      baseWhere,
      [{ album: { systemKind: 'asc' } }, { createdAt: 'asc' }, { id: 'asc' }],
      {
        include: {
          album: {
            include: {
              cover: true,
              artists: { where: { deletedAt: null } },
              genres: { include: { genre: true } },
            },
          },
        },
      },
    );
    expect(libraryAlbumRepository.count).toHaveBeenCalledWith(baseWhere);
  });

  it('should filter albums by genreId when provided', async () => {
    const genreId = 'genre-789';
    const query = new GetLibraryAlbumsQuery(mockUserId, 1, 10, genreId);

    libraryRepository.getByUserId.mockResolvedValue(mockLibrary);
    libraryAlbumRepository.getPaginated.mockResolvedValue(mockItems as any);
    libraryAlbumRepository.count.mockResolvedValue(mockTotal);

    await handler.execute(query);

    const expectedWhere = {
      libraryId: mockLibraryId,
      album: {
        genres: {
          some: { genreId },
        },
      },
    };

    expect(libraryAlbumRepository.getPaginated).toHaveBeenCalledWith(
      1,
      10,
      expectedWhere,
      [{ album: { systemKind: 'asc' } }, { createdAt: 'asc' }, { id: 'asc' }],
      {
        include: {
          album: {
            include: {
              cover: true,
              artists: { where: { deletedAt: null } },
              genres: { include: { genre: true } },
            },
          },
        },
      },
    );
    expect(libraryAlbumRepository.count).toHaveBeenCalledWith(expectedWhere);
  });

  it.each(['name', 'artist', 'year'] as const)(
    'orders every matching id before cutting the page when sorting by %s',
    async (sortBy) => {
      const query = new GetLibraryAlbumsQuery(
        mockUserId,
        2,
        10,
        'genre-1',
        { sortBy, sortOrder: 'desc' },
        'artist-1',
      );
      libraryRepository.getByUserId.mockResolvedValue(mockLibrary);
      libraryAlbumRepository.listIds.mockResolvedValue(['la-1', 'la-2']);
      libraryAlbumRepository.getSortedPageIds.mockResolvedValue(['la-2']);
      libraryAlbumRepository.findManyByIdsOrdered.mockResolvedValue(mockItems as any);
      libraryAlbumRepository.count.mockResolvedValue(11);

      await handler.execute(query);

      expect(libraryAlbumRepository.listIds).toHaveBeenCalledWith({
        libraryId: mockLibraryId,
        album: {
          genres: { some: { genreId: 'genre-1' } },
          artists: { some: { id: 'artist-1', deletedAt: null } },
        },
      });
      expect(libraryAlbumRepository.getSortedPageIds).toHaveBeenCalledWith({
        ids: ['la-1', 'la-2'],
        sortBy,
        sortOrder: 'desc',
        page: 2,
        limit: 10,
      });
      expect(libraryAlbumRepository.findManyByIdsOrdered).toHaveBeenCalledWith(['la-2'], {
        include: expect.any(Object),
      });
      expect(libraryAlbumRepository.getPaginated).not.toHaveBeenCalled();
    },
  );

  it('should throw PreconditionFailedException if user library not found', async () => {
    const query = new GetLibraryAlbumsQuery(mockUserId, 1, 10);
    libraryRepository.getByUserId.mockResolvedValue(null);

    await expect(handler.execute(query)).rejects.toThrow(PreconditionFailedException);
  });
});
