import { Visibility } from "../../database";
import { z } from "zod";
import { libraryGenreIdsSchema } from "../../utils/genre-ids";

export const UpdateLibraryTrackRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Track title cannot be empty")
    .max(255, "Track title must be 255 characters or less")
    .optional(),
  trackNumber: z
    .number({ error: "Enter a track number" })
    .int("Track number must be a whole number")
    .min(1, "Track number must be 1 or more")
    .optional(),
  diskNumber: z
    .number({ error: "Enter a disc number" })
    .int("Disc number must be a whole number")
    .min(1, "Disc number must be 1 or more")
    .optional(),
  duration: z.number().int().min(0).optional(),
  explicit: z.boolean().optional(),
  lyrics: z.string().max(10000).optional(),
  visibility: z.enum(Visibility).optional(),
  artistIds: z.array(z.string()).min(1).optional(),
  /** When set (including `[]`), replaces all track genres. Omit to leave genres unchanged. */
  genreIds: libraryGenreIdsSchema.optional(),
});

export type UpdateLibraryTrackRequest = z.infer<
  typeof UpdateLibraryTrackRequestSchema
>;
