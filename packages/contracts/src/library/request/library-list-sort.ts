import { z } from "zod";

/** Optional sorting of the library's artist and album lists. Send both fields or neither. */
export const libraryListSortShape = {
  sortBy: z.enum(["addedAt"]).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
};

export type LibraryListSort = {
  sortBy?: z.infer<typeof libraryListSortShape.sortBy>;
  sortOrder?: z.infer<typeof libraryListSortShape.sortOrder>;
};

export function requireWholeLibraryListSort(
  data: LibraryListSort,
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
