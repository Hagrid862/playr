import { z } from "zod";
import { libraryGenreIdsSchema } from "../../utils/genre-ids";
import { sha256HexSchema } from "../../utils/sha256";
import { zodRequiredString } from "../../utils/zod-shared";

const BulkCreateLibraryTrackItemSchema = z.object({
  title: zodRequiredString("Track title is required").pipe(
    z
      .string()
      .trim()
      .min(1, "Track title is required")
      .max(255, "Track title must be 255 characters or less"),
  ),
  trackNumber: z.number().int().min(1).default(1),
  diskNumber: z.number().int().min(1).default(1),
  explicit: z.boolean().default(false),
  artistIds: z.array(z.string()).min(1, "At least one artist is required"),
  /**
   * Size and MIME type of the audio that will follow, to check the storage quota before
   * anything is created.
   */
  fileSize: z.number().int().positive().optional(),
  fileType: z.string().max(100).optional(),
  /** Identifies the file, so that a repeated import finds the track made for it. */
  fileSha256: sha256HexSchema.optional(),
  /** Capped to match single-track create; keeps bulk `allGenreIds` aggregation bounded. */
  genreIds: libraryGenreIdsSchema.optional(),
});

export const BulkCreateLibraryTracksRequestSchema = z.object({
  tracks: z
    .array(BulkCreateLibraryTrackItemSchema)
    .min(1, "At least one track is required")
    .max(50, "Maximum 50 tracks per bulk create"),
});

export type BulkCreateLibraryTrackItem = z.infer<
  typeof BulkCreateLibraryTrackItemSchema
>;
export type BulkCreateLibraryTracksRequest = z.infer<
  typeof BulkCreateLibraryTracksRequestSchema
>;
