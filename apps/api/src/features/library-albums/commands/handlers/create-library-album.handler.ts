import { AlbumRepository } from '@/shared/repositories/album.repository';
import { ArtistRepository } from '@/shared/repositories/artist.repository';
import { GenreRepository } from '@/shared/repositories/genre.repository';
import { LibraryAlbumRepository } from '@/shared/repositories/library-album.repository';
import { LibraryRepository } from '@/shared/repositories/library.repository';
import { UnitOfWorkService } from '@/shared/services/unit-of-work.service';
import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  PreconditionFailedException,
} from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AlbumSchema, ZodAlbum } from '@repo/contracts';
import { CreateLibraryAlbumCommand } from '../impl/create-library-album.command';

const haveSameIds = (left: string[], right: string[]) =>
  left.length === right.length && left.every((id) => right.includes(id));

@CommandHandler(CreateLibraryAlbumCommand)
export class CreateLibraryAlbumHandler implements ICommandHandler<CreateLibraryAlbumCommand> {
  constructor(
    private readonly unitOfWork: UnitOfWorkService,
    private readonly libraryRepository: LibraryRepository,
    private readonly albumRepository: AlbumRepository,
    private readonly libraryAlbumRepository: LibraryAlbumRepository,
    private readonly genreRepository: GenreRepository,
    private readonly artistRepository: ArtistRepository,
  ) {}

  async execute(command: CreateLibraryAlbumCommand): Promise<ZodAlbum> {
    const { request, userId } = command;

    const library = await this.libraryRepository.getByUserId(userId);

    if (!library) {
      throw new PreconditionFailedException('User library not found');
    }

    const uniqueGenreIds =
      request.genreIds !== undefined ? [...new Set(request.genreIds)] : undefined;

    if (uniqueGenreIds !== undefined) {
      const assignable = await this.genreRepository.areGenreIdsAssignableToLibrary(
        library.id,
        uniqueGenreIds,
      );
      if (!assignable) {
        throw new BadRequestException(
          'One or more genres are invalid or not available to your library',
        );
      }
    }

    const dedupedArtistIds = [...new Set(request.artistIds)];
    const ownedCount = await this.artistRepository.countActiveOwnedByUser(dedupedArtistIds, userId);
    if (ownedCount !== dedupedArtistIds.length) {
      throw new BadRequestException(
        'One or more artists are invalid or you do not have permission to use them',
      );
    }

    const album = await this.unitOfWork.runInTransaction(async () => {
      // Two identical requests must not both find the name free.
      await this.unitOfWork.lock('album-name', `${userId}:${request.name}`);
      const existingAlbum = await this.albumRepository.getByNameForOwner(request.name, userId, {
        include: {
          artists: true,
          genres: true,
          tracks: {
            where: { deletedAt: null },
            select: {
              sourceSha256: true,
              audioFiles: { where: { isOriginal: true }, select: { contentSha256: true } },
            },
          },
        },
      });

      if (existingAlbum) {
        const files = new Set(request.fileSha256s);
        const holdsOnly = existingAlbum.tracks.every((track) =>
          track.audioFiles.length > 0
            ? track.audioFiles.some((audio) => files.has(audio.contentSha256 ?? ''))
            : files.has(track.sourceSha256 ?? ''),
        );
        // The same request again, after an import that stopped part way.
        const isRepeat =
          holdsOnly &&
          existingAlbum.type === request.type &&
          (existingAlbum.description ?? '') === (request.description ?? '') &&
          existingAlbum.releaseDate?.getTime() ===
            (request.releaseDate ? new Date(request.releaseDate).getTime() : undefined) &&
          haveSameIds(
            existingAlbum.artists.map((artist) => artist.id),
            dedupedArtistIds,
          ) &&
          haveSameIds(
            existingAlbum.genres.map((genre) => genre.genreId),
            uniqueGenreIds ?? [],
          );

        if (isRepeat) {
          // The tracks were only read to compare, and lack the fields of a response.
          const { tracks: _compared, ...repeated } = existingAlbum;
          return repeated;
        }
        throw new ConflictException('This album name is already taken');
      }

      const created = await this.albumRepository.create({
        name: request.name,
        description: request.description,
        type: request.type,
        releaseDate: request.releaseDate,
        visibility: 'private',
        access: {
          create: {
            userId: userId,
            role: 'owner',
          },
        },
        artists: {
          connect: dedupedArtistIds.map((id) => ({ id })),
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

      await this.libraryAlbumRepository.create({
        album: { connect: { id: created.id } },
        library: { connect: { id: library.id } },
      });

      return created;
    });

    const parsed = AlbumSchema.safeParse(album);

    if (!parsed.success) {
      throw new InternalServerErrorException('Failed to parse album');
    }

    return parsed.data;
  }
}
