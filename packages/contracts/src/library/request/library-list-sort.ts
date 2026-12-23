import { z } from "zod";

export const LibraryListSortOrderSchema = z.enum(["asc", "desc"]);

/** Fields the library's album list can be sorted by. */
export const LibraryAlbumListSortBySchema = z.enum([
  "addedAt",
  "name",
  "artist",
  "year",
]);

/** Fields the library's artist list can be sorted by. */
export const LibraryArtistListSortBySchema = z.enum(["addedAt", "name"]);

export type LibraryListSortOrder = z.infer<typeof LibraryListSortOrderSchema>;
export type LibraryAlbumListSortBy = z.infer<
  typeof LibraryAlbumListSortBySchema
>;
export type LibraryArtistListSortBy = z.infer<
  typeof LibraryArtistListSortBySchema
>;

/** Optional sorting of a library list. Send both fields or neither. */
export type LibraryListSort<SortBy extends string = LibraryAlbumListSortBy> = {
  sortBy?: SortBy;
  sortOrder?: LibraryListSortOrder;
};

export function requireWholeLibraryListSort(
  data: LibraryListSort<string>,
  ctx: z.RefinementCtx,
): void {
  if (!data.sortBy === !data.sortOrder) return;
  const missing = data.sortBy ? "sortOrder" : "sortBy";
  ctx.addIssue({
    code: "custom",
    message: `${missing} is required when sorting`,
    path: [missing],
  });
}
