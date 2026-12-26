import { z } from "zod";
import {
  LibraryArtistListSortBySchema,
  LibraryListSortOrderSchema,
  requireWholeLibraryListSort,
} from "../../library/request/library-list-sort";

export const GetLibraryArtistsRequestSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    genreId: z.string().optional(),
    sortBy: LibraryArtistListSortBySchema.optional(),
    sortOrder: LibraryListSortOrderSchema.optional(),
  })
  .superRefine(requireWholeLibraryListSort);

export type GetLibraryArtistsRequestDto = z.infer<
  typeof GetLibraryArtistsRequestSchema
>;
