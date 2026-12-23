# Playr API

The API handles authentication, library data, audio streaming, and playback sync. Run the full local stack with Docker Compose as described in the [root README](../../README.md).

## Configuration

When running the API directly, copy [.env.example](.env.example) to `apps/api/.env`. Run the API from `apps/api` so it loads that file. With Compose, the API receives its environment from the Compose file.

- `NODE_ENV` accepts `development`, `test`, or `production` and defaults to `development`. Swagger is available at `/docs` in development and tests.
- `API_PREFIX` is optional. For example, `api/v1` moves `/health` to `/api/v1/health`. Include the HTTP prefix in the web app's `VITE_API_URL` when you configure it. Socket.IO still uses the host origin.
- `THROTTLE_ENABLED` and `S3_USE_SSL` accept `true` or `false`. Their defaults are `true` and `false`, respectively. Use the intended protocol directly in a full `S3_ENDPOINT` URL.
- Set `DATABASE_URL`, both JWT secrets, the S3 endpoint and credentials, and the public and private bucket names. Local Compose initializes `public` and `private`.
- Local mail uses `MAIL_HOST` and `MAIL_PORT`. Production requires `RESEND_API_KEY` and `MAIL_FROM` and rejects the example JWT and MinIO credentials.
