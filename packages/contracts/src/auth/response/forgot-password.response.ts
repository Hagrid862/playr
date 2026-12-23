import { createApiResponseSchema } from "../../api";
import { z } from "zod";

export const ForgotPasswordResponseSchema = createApiResponseSchema(
  z.object({
    accepted: z.literal(true),
  }),
);

export type ForgotPasswordResponse = z.infer<
  typeof ForgotPasswordResponseSchema
>;
