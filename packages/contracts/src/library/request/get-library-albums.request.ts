import { z } from "zod";
import {
  LibraryAlbumListSortBySchema,
  LibraryListSortOrderSchema,
  requireWholeLibraryListSort,
} from "./library-list-sort";

export const GetLibraryAlbumsRequestSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    genreId: z.string().optional(),
    artistId: z.string().optional(),
    sortBy: LibraryAlbumListSortBySchema.optional(),
    sortOrder: LibraryListSortOrderSchema.optional(),
  })
  .superRefine(requireWholeLibraryListSort);

export type GetLibraryAlbumsRequest = z.infer<
  typeof GetLibraryAlbumsRequestSchema
>;
