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
pnpm prisma:generate
pnpm docker:test:up:prod
pnpm test:e2e
```

## Where to set variables

| Process                                 | Configuration                                                                                                                                         |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker Compose and host Prisma commands | [.env.example](.env.example). Copy it to `.env` at the repository root.                                                                               |
| API launched directly from `apps/api`   | [apps/api/.env.example](apps/api/.env.example). See the [API guide](apps/api/README.md).                                                              |
| Web launched directly from `apps/web`   | [apps/web/.env.example](apps/web/.env.example). Use the API URL reachable from the browser. Compose takes `VITE_API_URL` from the root configuration. |

## Production configuration

Before building and starting the stack, supply deployment values for the database, separate JWT secrets, MinIO credentials, CORS origins, and browser-facing API URL. Set `RESEND_API_KEY` and `MAIL_FROM` to an address on your verified sending domain. Keep the environment file out of Git. The production API exposes health at `/health` by default and omits the Swagger routes. [Resend sending domains](https://resend.com/docs/dashboard/domains/introduction)

To verify delivery, register a test account with an inbox you control. Check that the verification email arrives from `MAIL_FROM` and that the code verifies the account.

## Deploying and updating

Use a distinct `IMAGE_TAG` for each release. Keep the same Compose project name and database and MinIO volumes across releases.

```sh
docker compose -f docker-compose.prod.yml up --build --wait --wait-timeout 180
```

Compose runs `prisma migrate deploy` in the `migrate` service after PostgreSQL is ready. API startup requires successful migration and bucket setup, plus healthy PostgreSQL, Redis and MinIO. If migration fails, inspect `docker compose -f docker-compose.prod.yml logs migrate` before retrying.

Admin and Artist use the optional `extras` profile. To build their images separately, run `docker compose -f docker-compose.prod.yml build admin artist`.

### One-time baseline for a database created with `db push`

This procedure applies to a database on the schema immediately before PLA-14, with no `_prisma_migrations` table. Fresh databases and installations with an existing migration history use the normal deployment command.

1. Pause writes, back up PostgreSQL and rehearse the procedure on a restored copy. Build the migration image with `docker compose -f docker-compose.prod.yml build migrate`.
2. Apply the idempotent SQL in `packages/db/prisma/migrations/20260514120000_add_fuzzy_search_indexes/migration.sql` to the database using `psql -v ON_ERROR_STOP=1 -f`. This creates the extension and the three indexes that the old Prisma schema could omit.
3. From the PLA-14 checkout with the same Compose project and release environment, verify the database schema and record the 16 existing migrations as applied. The comparison must report no difference before recording any history.

```sh
(
  set -eu
  compose() { docker compose -f docker-compose.prod.yml "$@"; }
  compose run --rm -T migrate migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
  for migration_file in packages/db/prisma/migrations/*/migration.sql; do
    migration_dir=${migration_file%/*}
    migration=${migration_dir##*/}
    compose run --rm -T migrate migrate resolve --applied "$migration"
    [ "$migration" != 20260529120000_user_storage_quota_bytes ] || break
  done
)
```

4. Run the normal deployment command and verify the data and API. If the schema comparison reports differences, reconcile them on a copy before recording migration history.
