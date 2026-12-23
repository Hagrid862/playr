import { createApiResponseSchema } from "../../api";
import { z } from "zod";

export const RecoverPasswordResponseSchema = createApiResponseSchema(
  z.object({
    success: z.literal(true),
  }),
);

export type RecoverPasswordResponse = z.infer<
  typeof RecoverPasswordResponseSchema
>;
