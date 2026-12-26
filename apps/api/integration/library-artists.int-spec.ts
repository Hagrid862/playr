import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ArtistGetPayload,
  Image,
  Library,
  LibraryAlbum,
  LibraryArtist,
  PrismaClient,
} from '@repo/db';
import {
  albumBuilder,
  artistBuilder,
  imageBuilder,
  libraryAlbumBuilder,
  libraryArtistBuilder,
  libraryBuilder,
} from '@repo/testing/builders';
import { PrismaServiceMock } from '../src/testing/prisma-service.mock';
import request from 'supertest';
import { ImageService } from '../src/shared/services/image.service';
import { StorageService } from '../src/shared/services/storage.service';
import './setup-env';
import { setupJwtAuthPrismaMocks } from './jwt-auth-prisma-setup';
import { createIntegrationApp } from './test-utils';
import { fakeFindMany, rowsAddedInOrder } from './fake-find-many';

// Helper type for Artist with relations matching repository include
type ArtistWithRelations = ArtistGetPayload<{
  include: { avatar: true; banner: true };
}>;

// Helper type for LibraryArtist with relations matching repository include
type LibraryArtistWithRelations = LibraryArtist & {
  artist: ArtistWithRelations;
};

describe('LibraryArtistsController (Integration)', () => {
  let app: INestApplication;
  let prismaMock: PrismaServiceMock;
  let jwtService: JwtService;
  let config: ConfigService;
  let storageServiceMock: { uploadFile: any; deleteFile: any };
  let imageServiceMock: { validateImage: any; resizeToMaxDimension: any };

  beforeAll(async () => {
    storageServiceMock = {
      uploadFile: vi.fn(),
      deleteFile: vi.fn().mockResolvedValue(undefined),
    };
    imageServiceMock = {
      validateImage: vi.fn(),
      resizeToMaxDimension: vi.fn(),
    };

    const setup = await createIntegrationApp((builder) => {
      return builder
        .overrideProvider(StorageService)
        .useValue(storageServiceMock)
        .overrideProvider(ImageService)
        .useValue(imageServiceMock);
    });

    app = setup.app;
    prismaMock = setup.prismaMock;
    jwtService = app.get(JwtService);
    config = app.get(ConfigService);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    setupJwtAuthPrismaMocks(prismaMock);
  });

  afterAll(async () => {
    await app.close();
  });

  const getAuthHeader = async (userId: string = 'user-123') => {
    const token = await jwtService.signAsync(
      { sub: userId, username: 'testuser', sessionId: 'session-123' },
      {
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: '15m',
      },
    );
    return `Bearer ${token}`;
  };

  const mockLibrary: Library = libraryBuilder({
    id: 'library-123',
    userId: 'user-123',
  });

  const mockArtist: ArtistWithRelations = {
    ...artistBuilder({
      id: 'artist-123',
    }),
    avatar: null,
    banner: null,
  };

  const mockLibraryArtist: LibraryArtistWithRelations = {
    ...libraryArtistBuilder({
      id: 'lib-artist-123',
      libraryId: 'library-123',
      artistId: 'artist-123',
    }),
    artist: mockArtist,
  };

  const mockImage: Image = imageBuilder({
    id: 'img-123',
  });

  describe('POST /library/artists', () => {
    it('should create an artist successfully (201)', async () => {
      const authHeader = await getAuthHeader();

      prismaMock.client.library.findUnique.mockResolvedValue(mockLibrary);
      prismaMock.client.artist.findFirst.mockResolvedValue(null); // No conflict
      prismaMock.client.artist.create.mockResolvedValue(mockArtist);
      prismaMock.client.libraryArtist.create.mockResolvedValue(mockLibraryArtist);

      const response = await request(app.getHttpServer())
        .post('/library/artists')
        .set('Authorization', authHeader)
        .send({
          name: 'Test Artist',
          description: 'Test Description',
        })
        .expect(201);

      expect(response.body.data.id).toBe(mockArtist.id);
      expect(response.body.data.name).toBe(mockArtist.name);
    });

    it('should return 409 if artist name already exists for user', async () => {
      const authHeader = await getAuthHeader();

      prismaMock.client.library.findUnique.mockResolvedValue(mockLibrary);
      prismaMock.client.artist.findFirst.mockResolvedValue(mockArtist); // Conflict

      await request(app.getHttpServer())
        .post('/library/artists')
        .set('Authorization', authHeader)
        .send({
          name: 'Test Artist',
        })
        .expect(409);
    });

    it('should return 400 for invalid input', async () => {
      const authHeader = await getAuthHeader();

      await request(app.getHttpServer())
        .post('/library/artists')
        .set('Authorization', authHeader)
        .send({
          // Missing name
          description: 'Test Description',
        })
        .expect(400);
    });
  });

  describe('GET /library/artists', () => {
    it('should return a list of artists (200)', async () => {
      const authHeader = await getAuthHeader();

      prismaMock.client.library.findUnique.mockResolvedValue(mockLibrary);
      prismaMock.client.libraryArtist.findMany.mockResolvedValue([
        mockLibraryArtist,
      ] as LibraryArtist[]);
      prismaMock.client.libraryArtist.count.mockResolvedValue(1);

      const response = await request(app.getHttpServer())
        .get('/library/artists')
        .set('Authorization', authHeader)
        .expect(200);

      expect(response.body.data.items).toHaveLength(1);
      expect(response.body.data.items[0].artist.id).toBe(mockArtist.id);
      expect(response.body.data.total).toBe(1);
    });

    it('should handle pagination', async () => {
      const authHeader = await getAuthHeader();

      prismaMock.client.library.findUnique.mockResolvedValue(mockLibrary);
      prismaMock.client.libraryArtist.findMany.mockResolvedValue([]);
      prismaMock.client.libraryArtist.count.mockResolvedValue(0);

      await request(app.getHttpServer())
        .get('/library/artists?page=2&limit=5')
        .set('Authorization', authHeader)
        .expect(200);

      expect(prismaMock.client.libraryArtist.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 5,
          take: 5,
        }),
      );
    });
  });

  describe('GET /library/artists sorted by date added (PLA-44)', () => {
    const added = rowsAddedInOrder(15, 'lib-artist', (id, createdAt) => ({
      ...mockLibraryArtist,
      id,
      createdAt,
    }));

    beforeEach(() => {
      prismaMock.client.library.findUnique.mockResolvedValue(mockLibrary);
      prismaMock.client.libraryArtist.findMany.mockImplementation(fakeFindMany(added) as never);
      prismaMock.client.libraryArtist.count.mockResolvedValue(added.length);
    });

    const getIds = async (query: string) => {
      const response = await request(app.getHttpServer())
        .get(`/library/artists?${query}`)
        .set('Authorization', await getAuthHeader())
        .expect(200);
      return response.body.data.items.map((item: { id: string }) => item.id);
    };

    const newestFirst = added.map((row) => row.id).reverse();

    it('cuts the page after sorting, so the newest artist is in the first 12', async () => {
      const query = 'limit=12&sortBy=addedAt&sortOrder=desc';

      expect(await getIds(query)).toEqual(newestFirst.slice(0, 12));
      expect(await getIds(`${query}&page=2`)).toEqual(newestFirst.slice(12));
    });

    it('gives requests without a sort a stable order, oldest first', async () => {
      const oldestFirst = added.map((row) => row.id);

      expect(await getIds('limit=12')).toEqual(oldestFirst.slice(0, 12));
      expect(await getIds('limit=12&page=2')).toEqual(oldestFirst.slice(12));
    });

    it.each(['sortBy=addedAt', 'sortOrder=desc', 'sortBy=duration&sortOrder=desc'])(
      'rejects %s (400)',
      async (query) => {
        await request(app.getHttpServer())
          .get(`/library/artists?${query}`)
          .set('Authorization', await getAuthHeader())
          .expect(400);
      },
    );
  });

  describe('GET /library/artists/:id', () => {
    it('should return an artist by id (200)', async () => {
      const authHeader = await getAuthHeader();

      prismaMock.client.libraryArtist.findFirst.mockResolvedValue(
        mockLibraryArtist as LibraryArtist,
      );

      const response = await request(app.getHttpServer())
        .get(`/library/artists/${mockArtist.id}`)
        .set('Authorization', authHeader)
        .expect(200);

      expect(response.body.data.artist.id).toBe(mockArtist.id);
    });

    it('should return 404 if artist not found', async () => {
      const authHeader = await getAuthHeader();

      prismaMock.client.libraryArtist.findFirst.mockResolvedValue(null);

      await request(app.getHttpServer())
        .get('/library/artists/non-existent')
        .set('Authorization', authHeader)
        .expect(404);
    });
  });

  describe('PATCH /library/artists/:id', () => {
    it('should update an artist successfully (200)', async () => {
      const authHeader = await getAuthHeader();
      const updatedArtist: ArtistWithRelations = { ...mockArtist, name: 'Updated Name' };

      // First call: retrieve artist via getByIdForOwner; second: name collision check via getByNameForOwner
      prismaMock.client.artist.findFirst.mockResolvedValueOnce(mockArtist);
      prismaMock.client.artist.findFirst.mockResolvedValueOnce(null); // Check conflict

      prismaMock.client.artist.update.mockResolvedValue(updatedArtist);

      const response = await request(app.getHttpServer())
        .patch(`/library/artists/${mockArtist.id}`)
        .set('Authorization', authHeader)
        .send({ name: 'Updated Name' })
        .expect(200);

      expect(response.body.data.name).toBe('Updated Name');
    });

    it('should return 404 if artist to update not found', async () => {
      const authHeader = await getAuthHeader();

      prismaMock.client.artist.findFirst.mockResolvedValue(null);

      await request(app.getHttpServer())
        .patch('/library/artists/non-existent')
        .set('Authorization', authHeader)
        .send({ name: 'Updated Name' })
        .expect(404);
    });
  });

  describe('DELETE /library/artists/:id', () => {
    it('should delete an artist successfully (200)', async () => {
      const authHeader = await getAuthHeader();

      prismaMock.client.library.findUnique.mockResolvedValue(mockLibrary);
      prismaMock.client.artist.findFirst.mockResolvedValue(mockArtist);
      prismaMock.client.artist.findUnique.mockResolvedValue(mockArtist);

      prismaMock.client.artist.delete.mockResolvedValue(mockArtist);

      const response = await request(app.getHttpServer())
        .delete(`/library/artists/${mockArtist.id}`)
        .set('Authorization', authHeader)
        .expect(200);

      expect(response.body.data).toBeDefined();
    });

    it('should return 404 if artist to delete not found', async () => {
      const authHeader = await getAuthHeader();

      prismaMock.client.library.findUnique.mockResolvedValue(mockLibrary);
      prismaMock.client.artist.findFirst.mockResolvedValue(null);
      prismaMock.client.artist.findUnique.mockResolvedValue(null);

      await request(app.getHttpServer())
        .delete('/library/artists/non-existent')
        .set('Authorization', authHeader)
        .expect(404);
    });
  });

  describe('GET /library/artists/:id/albums', () => {
    it('should return artist albums (200)', async () => {
      const authHeader = await getAuthHeader();

      prismaMock.client.library.findUnique.mockResolvedValue(mockLibrary);

      const mockAlbum = albumBuilder({
        id: 'album-123',
      });

      const mockLibraryAlbum = {
        ...libraryAlbumBuilder({
          id: 'lib-album-123',
          libraryId: 'library-123',
          albumId: 'album-123',
        }),
        album: mockAlbum,
      };

      prismaMock.client.libraryArtist.findFirst.mockResolvedValue(
        mockLibraryArtist as LibraryArtist,
      );
      prismaMock.client.libraryAlbum.findMany.mockResolvedValue([
        mockLibraryAlbum,
      ] as LibraryAlbum[]);
      prismaMock.client.libraryAlbum.count.mockResolvedValue(1);

      const response = await request(app.getHttpServer())
        .get(`/library/artists/${mockArtist.id}/albums`)
        .set('Authorization', authHeader)
        .expect(200);

      expect(response.body.data.items).toBeInstanceOf(Array);
      expect(response.body.data.total).toBe(1);
    });
  });

  describe('POST /library/artists/:id/avatar', () => {
    it('should upload avatar successfully (201)', async () => {
      const authHeader = await getAuthHeader();
      const mockFile = Buffer.from('test-image');

      prismaMock.client.artist.findFirst.mockResolvedValue(mockArtist);
      prismaMock.client.artist.findUnique.mockResolvedValue(mockArtist);
      imageServiceMock.validateImage.mockResolvedValue(true);
      imageServiceMock.resizeToMaxDimension.mockResolvedValue(mockFile);
      storageServiceMock.uploadFile.mockResolvedValue({
        url: 'https://cdn.example.com/avatar.webp',
        key: 'avatar.webp',
      });

      // Transaction mock
      prismaMock.mainClient.$transaction.mockImplementation(
        async (cb: (client: PrismaClient) => Promise<any>) => cb(prismaMock.client),
      );

      const mockAvatarImage: Image = {
        ...mockImage,
        id: 'img-avatar',
        key: 'avatar.webp',
        url: 'https://cdn.example.com/avatar.webp',
      };

      prismaMock.client.image.create.mockResolvedValue(mockAvatarImage);

      prismaMock.client.artist.update.mockResolvedValue({
        ...mockArtist,
        avatarId: 'img-avatar',
      });

      const response = await request(app.getHttpServer())
        .post(`/library/artists/${mockArtist.id}/avatar`)
        .set('Authorization', authHeader)
        .attach('file', mockFile, 'avatar.png')
        .expect(201);

      expect(response.body.data.id).toBe('img-avatar');
    });
  });

  describe('POST /library/artists/:id/banner', () => {
    it('should upload banner successfully (201)', async () => {
      const authHeader = await getAuthHeader();
      const mockFile = Buffer.from('test-image');

      prismaMock.client.artist.findFirst.mockResolvedValue(mockArtist);
      prismaMock.client.artist.findUnique.mockResolvedValue(mockArtist);
      imageServiceMock.validateImage.mockResolvedValue(true);
      imageServiceMock.resizeToMaxDimension.mockResolvedValue(mockFile);
      storageServiceMock.uploadFile.mockResolvedValue({
        url: 'https://cdn.example.com/banner.webp',
        key: 'banner.webp',
      });

      // Transaction mock
      prismaMock.mainClient.$transaction.mockImplementation(
        async (cb: (client: PrismaClient) => Promise<any>) => cb(prismaMock.client),
      );

      const mockBannerImage: Image = {
        ...mockImage,
        id: 'img-banner',
        key: 'banner.webp',
        url: 'https://cdn.example.com/banner.webp',
      };

      prismaMock.client.image.create.mockResolvedValue(mockBannerImage);

      prismaMock.client.artist.update.mockResolvedValue({
        ...mockArtist,
        bannerId: 'img-banner',
      });

      const response = await request(app.getHttpServer())
        .post(`/library/artists/${mockArtist.id}/banner`)
        .set('Authorization', authHeader)
        .attach('file', mockFile, 'banner.png')
        .expect(201);

      expect(response.body.data.id).toBe('img-banner');
    });
  });
});
