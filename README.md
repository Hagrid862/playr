# Playr

Playr streams music from a personal library. The monorepo contains the NestJS API, the React web player, the admin and artist apps, and the Playwright tests.

## Start on a fresh checkout

Use Node.js 24 or newer, pnpm 10.32.1, and Docker Compose.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
pnpm prisma:generate
docker compose up -d
docker compose logs -f api
```

Open the player at <http://localhost:3000>. The API listens at <http://localhost:8000>, and Mailhog shows signup and password reset messages at <http://localhost:8025>. The first container start installs dependencies and initializes the local database.

Run checks from the repository root.

```sh
pnpm check-types
pnpm test:unit
pnpm test:integration
```

To run Playwright against the local stack, install Chromium and start Compose with the test override.

```sh
pnpm --filter @repo/e2e ci:install-browsers
pnpm docker:test:up
pnpm test:e2e
```

## Where to set variables

| Process                                 | Configuration                                                                                                                                         |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker Compose and host Prisma commands | [.env.example](.env.example). Copy it to `.env` at the repository root.                                                                               |
| API launched directly from `apps/api`   | [apps/api/.env.example](apps/api/.env.example). See the [API guide](apps/api/README.md).                                                              |
| Web launched directly from `apps/web`   | [apps/web/.env.example](apps/web/.env.example). Use the API URL reachable from the browser. Compose takes `VITE_API_URL` from the root configuration. |

## Production configuration

Before running `docker compose -f docker-compose.prod.yml up -d`, supply deployment values for the database, separate JWT secrets, MinIO credentials, CORS origins, and browser-facing API URL. Set `RESEND_API_KEY` and `MAIL_FROM` to an address on your verified sending domain. Keep the environment file out of Git. The production API exposes health at `/health` by default and omits the Swagger routes. [Resend sending domains](https://resend.com/docs/dashboard/domains/introduction)

To verify delivery, register a test account with an inbox you control. Check that the verification email arrives from `MAIL_FROM` and that the code verifies the account.
