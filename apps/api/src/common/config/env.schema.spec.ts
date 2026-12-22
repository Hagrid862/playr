import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { envSchema, validateEnv } from './env.schema';

describe('envSchema', () => {
  const validConfig = {
    DATABASE_URL: 'http://localhost:5432',
    JWT_ACCESS_SECRET: 'access-secret',
    JWT_REFRESH_SECRET: 'refresh-secret',
    S3_ENDPOINT: 's3.example.com',
    S3_ACCESS_KEY: 'access-key',
    S3_SECRET_KEY: 'secret-key',
    S3_PUBLIC_BUCKET: 'public-bucket',
    S3_PRIVATE_BUCKET: 'private-bucket',
    MAIL_HOST: 'mail.example.com',
  };

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('should validate a correct config and return parsed data', () => {
    const result = validateEnv(validConfig);

    expect(result).toMatchObject({
      PORT: 8000,
      DATABASE_URL: 'http://localhost:5432',
      JWT_ACCESS_SECRET: 'access-secret',
      JWT_REFRESH_SECRET: 'refresh-secret',
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
      REFRESH_TOKEN_REUSE_GRACE_SECONDS: 10,
      S3_ENDPOINT: 's3.example.com',
      S3_ACCESS_KEY: 'access-key',
      S3_SECRET_KEY: 'secret-key',
      S3_USE_SSL: false,
      S3_PUBLIC_BUCKET: 'public-bucket',
      S3_PRIVATE_BUCKET: 'private-bucket',
      MAIL_HOST: 'mail.example.com',
      MAIL_PORT: 1025,
      MAIL_FROM: 'noreply@playr.com',
      THROTTLE_ENABLED: true,
      LIBRARY_STORAGE_QUOTA_BYTES: 5 * 1024 * 1024 * 1024,
    });
  });

  it('should throw an error and log if config is invalid', () => {
    const invalidConfig = { ...validConfig, DATABASE_URL: 'not-a-url' };

    expect(() => validateEnv(invalidConfig)).toThrow('Invalid environment variables');
    expect(console.error).toHaveBeenCalled();
  });

  it('should coerce numbers and booleans correctly', () => {
    const config = {
      ...validConfig,
      PORT: '9000',
      S3_USE_SSL: 'true',
    };

    const result = validateEnv(config);

    expect(result.PORT).toBe(9000);
    expect(result.S3_USE_SSL).toBe(true);
  });

  it('should handle missing optional fields', () => {
    const result = validateEnv(validConfig);
    expect(result.MAIL_USER).toBeUndefined();
    expect(result.MAIL_PASS).toBeUndefined();
    expect(result.REDIS_PASSWORD).toBeUndefined();
  });

  it('should include provided optional fields', () => {
    const config = {
      ...validConfig,
      MAIL_USER: 'test-user',
      MAIL_PASS: 'test-pass',
      REDIS_PASSWORD: 'redis-secret',
    };

    const result = validateEnv(config);
    expect(result.MAIL_USER).toBe('test-user');
    expect(result.MAIL_PASS).toBe('test-pass');
    expect(result.REDIS_PASSWORD).toBe('redis-secret');
  });

  it('should validate S3_PUBLIC_URL if provided', () => {
    const config = {
      ...validConfig,
      S3_PUBLIC_URL: 'https://cdn.example.com',
    };

    const result = validateEnv(config);
    expect(result.S3_PUBLIC_URL).toBe('https://cdn.example.com');
  });

  it.each(['true', 'false', true, false])('parses both flags from %s', (value) => {
    const config = validateEnv({ ...validConfig, S3_USE_SSL: value, THROTTLE_ENABLED: value });
    const expected = value === true || value === 'true';
    expect(config).toMatchObject({ S3_USE_SSL: expected, THROTTLE_ENABLED: expected });
  });

  it.each(['S3_USE_SSL', 'THROTTLE_ENABLED'])('rejects typos in %s', (key) => {
    expect(envSchema.safeParse({ ...validConfig, [key]: 'flase' }).success).toBe(false);
  });

  it('normalizes a route prefix and accepts an empty prefix', () => {
    expect(validateEnv({ ...validConfig, API_PREFIX: '/api/v1/' }).API_PREFIX).toBe('api/v1');
    expect(validateEnv({ ...validConfig, API_PREFIX: '' }).API_PREFIX).toBeUndefined();
  });

  it.each(['api/*', 'https://example.com', 'api//v1', 'api/:id'])('rejects prefix %s', (prefix) => {
    expect(envSchema.safeParse({ ...validConfig, API_PREFIX: prefix }).success).toBe(false);
  });

  it('rejects a misspelled NODE_ENV', () => {
    expect(envSchema.safeParse({ ...validConfig, NODE_ENV: 'prod' }).success).toBe(false);
  });

  const productionConfig = {
    ...validConfig,
    NODE_ENV: 'production',
    RESEND_API_KEY: 're_test_key',
    MAIL_FROM: 'playr@example.com',
  };

  it('accepts explicit Resend configuration in production without SMTP', () => {
    expect(validateEnv({ ...productionConfig, MAIL_HOST: undefined })).toMatchObject({
      RESEND_API_KEY: 're_test_key',
      MAIL_FROM: 'playr@example.com',
    });
  });

  it('requires a Resend key and sender in production even when SMTP is configured', () => {
    const result = envSchema.safeParse({
      ...productionConfig,
      RESEND_API_KEY: undefined,
      MAIL_FROM: undefined,
    });
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([
      'RESEND_API_KEY',
      'MAIL_FROM',
    ]);
  });

  it.each([
    ['JWT_ACCESS_SECRET', 'secret'],
    ['JWT_REFRESH_SECRET', 'change-me-to-something-secure-refresh'],
    ['S3_ACCESS_KEY', 'minioadmin'],
    ['S3_SECRET_KEY', 'minioadmin'],
  ])('rejects example production credentials in %s', (key, value) => {
    const result = envSchema.safeParse({ ...productionConfig, [key]: value });
    expect(result.error?.issues).toEqual([expect.objectContaining({ path: [key] })]);
  });

  it('accepts 0 to disable the refresh token grace window', () => {
    const result = validateEnv({ ...validConfig, REFRESH_TOKEN_REUSE_GRACE_SECONDS: '0' });
    expect(result.REFRESH_TOKEN_REUSE_GRACE_SECONDS).toBe(0);
  });

  it.each(['', '  '])('keeps the default grace window for a blank value "%s"', (value) => {
    const result = validateEnv({ ...validConfig, REFRESH_TOKEN_REUSE_GRACE_SECONDS: value });
    expect(result.REFRESH_TOKEN_REUSE_GRACE_SECONDS).toBe(10);
  });

  it.each(['-1', '61', '1.5', 'ten'])('rejects a grace window of %s seconds', (value) => {
    const result = envSchema.safeParse({
      ...validConfig,
      REFRESH_TOKEN_REUSE_GRACE_SECONDS: value,
    });
    expect(result.success).toBe(false);
  });

  it('should throw when neither RESEND_API_KEY nor MAIL_HOST is set', () => {
    const { MAIL_HOST: _mailHost, ...withoutMailHost } = validConfig;

    expect(() => validateEnv(withoutMailHost)).toThrow('Invalid environment variables');
  });
});
