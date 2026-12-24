import { AlbumType } from "../../database";
import { z } from "zod";
import { zodDateTimeNullable } from "../../utils";
import { libraryAlbumCreateArtistIdsSchema } from "../../utils/artist-ids";
import { libraryGenreIdsSchema } from "../../utils/genre-ids";
import { sha256HexSchema } from "../../utils/sha256";
import { zodRequiredString } from "../../utils/zod-shared";

export const CreateLibraryAlbumRequestSchema = z.object({
  name: zodRequiredString("Album name is required").pipe(
    z
      .string()
      .trim()
      .min(1, "Album name is required")
      .max(255, "Album name must be 255 characters or less"),
  ),
  description: z
    .string()
    .max(2048, "Description must be 2048 characters or less")
    .optional(),
  type: z.enum(AlbumType),
  /** Album credits: at least one artist the user owns. */
  artistIds: libraryAlbumCreateArtistIdsSchema,
  releaseDate: zodDateTimeNullable(),
  /** Optional initial genres (system + this library's custom). */
  genreIds: libraryGenreIdsSchema.optional(),
  /**
   * The audio files about to be imported. An album of this name that holds nothing but
   * these files is the same import sent again, and is returned instead of refused.
   */
  fileSha256s: z.array(sha256HexSchema).max(1000).optional(),
});

export type CreateLibraryAlbumRequest = z.infer<
  typeof CreateLibraryAlbumRequestSchema
>;
