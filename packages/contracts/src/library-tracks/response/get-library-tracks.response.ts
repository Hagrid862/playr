import { z } from "zod";
import { createApiResponseSchema } from "../../api";
import { TrackListItemSchema } from "../../schemas";

export const GetLibraryTracksResponseSchema = createApiResponseSchema(
  z.object({
    items: z.array(TrackListItemSchema),
    total: z.number(),
    page: z.number(),
    limit: z.number(),
  }),
);

export type GetLibraryTracksResponse = z.infer<
  typeof GetLibraryTracksResponseSchema
>;
