import { z } from 'zod';

const envBoolean = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((value) => value === true || value === 'true');

const exampleSecrets = new Set([
  'secret',
  'refresh_secret',
  'test-access-secret',
  'test-refresh-secret',
  'change-me-to-something-secure',
  'change-me-to-something-secure-refresh',
  'minioadmin',
]);

const envSchemaBase = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PREFIX: z
    .string()
    .regex(/^\/?[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?$/)
    .transform((value) => value.replace(/^\/|\/$/g, ''))
    .or(z.literal('').transform(() => undefined))
    .optional(),
  PORT: z.coerce.number().default(8000),
  DATABASE_URL: z.string().url(),

  // JWT
  JWT_ACCESS_SECRET: z.string().min(1),
  JWT_REFRESH_SECRET: z.string().min(1),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  /** How long an already-rotated refresh token still returns its successor. 0 disables. */
  REFRESH_TOKEN_REUSE_GRACE_SECONDS: z.preprocess(
    // A blank value means "not set": coercing it would give 0 and silently disable the window.
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.coerce.number().int().min(0).max(60).default(10),
  ),

  // S3
  S3_ENDPOINT: z.string().min(1),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  S3_USE_SSL: envBoolean.default(false),
  S3_PUBLIC_BUCKET: z.string().min(1),
  S3_PRIVATE_BUCKET: z.string().min(1),
  S3_PUBLIC_URL: z.url().optional(),

  // Mail — use RESEND_API_KEY (production) or MAIL_HOST SMTP (local Mailhog)
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  MAIL_HOST: z.string().min(1).optional(),
  MAIL_PORT: z.coerce.number().default(1025),
  MAIL_USER: z.string().optional(),
  MAIL_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),

  // Throttling
  THROTTLE_ENABLED: envBoolean.default(true),

  // Redis
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z.string().optional(),

  /** Max age of `PlaybackState.updatedAt` before reads treat state as absent (ms). Default 30 days. */
  PLAYBACK_STATE_STALE_AFTER_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(1000 * 60 * 60 * 24 * 30),

  /** Default per-user library audio storage cap (bytes). Overridden by User.storageQuotaBytes when set. */
  LIBRARY_STORAGE_QUOTA_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(5 * 1024 * 1024 * 1024),
});

export const envSchema = envSchemaBase
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== 'production') {
      if (!data.RESEND_API_KEY && !data.MAIL_HOST) {
        ctx.addIssue({
          code: 'custom',
          message: 'Either RESEND_API_KEY or MAIL_HOST must be set',
          path: ['RESEND_API_KEY'],
        });
      }
      return;
    }

    if (!data.RESEND_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        message: 'RESEND_API_KEY is required in production',
        path: ['RESEND_API_KEY'],
      });
    }
    if (!z.email().safeParse(data.MAIL_FROM).success) {
      ctx.addIssue({
        code: 'custom',
        message: 'MAIL_FROM must be a sender email address in production',
        path: ['MAIL_FROM'],
      });
    }
    for (const key of [
      'JWT_ACCESS_SECRET',
      'JWT_REFRESH_SECRET',
      'S3_ACCESS_KEY',
      'S3_SECRET_KEY',
    ] as const) {
      const value = data[key].trim().toLowerCase();
      if (!value || exampleSecrets.has(value)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Replace the example credential before starting in production',
          path: [key],
        });
      }
    }
  })
  .transform((data) => ({ ...data, MAIL_FROM: data.MAIL_FROM ?? 'noreply@playr.com' }));

export type Env = z.infer<typeof envSchema>;

export const validateEnv = (config: Record<string, unknown>) => {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    console.error('❌ Invalid environment variables:', result.error.format());
    throw new Error('Invalid environment variables');
  }

  return result.data;
};
