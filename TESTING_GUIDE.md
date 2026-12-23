# Testing Guide

## Overview

This monorepo uses two test runners:

- **Vitest** — Unit & integration tests (`apps/api`, frontend apps)
- **Playwright** — End-to-end tests (`apps/e2e`)

The `@repo/testing` package provides builders (data builders, request builders), NestJS test utilities (`createMock`, `createMockProviders`), and web test helpers (`customRender` with React Query providers). The Prisma mocks (`PrismaServiceMock`, `createPrismaMock`) live in `apps/api/src/testing`.

## Commands (from root)

| Command                 | What it runs                         |
| ----------------------- | ------------------------------------ |
| `pnpm test`             | All tests (unit + integration + e2e) |
| `pnpm test:unit`        | All unit tests                       |
| `pnpm test:integration` | API integration tests                |
| `pnpm test:e2e`         | Playwright E2E tests                 |

## Running tests in a specific package

```sh
pnpm --filter @repo/api test:unit
pnpm --filter @repo/api test:integration
pnpm --filter @repo/e2e test:e2e
```

## Filtering tests

### Vitest (unit / integration)

Use `--` to pass flags through pnpm/turbo to vitest:

```sh
# By name (pattern match)
pnpm --filter @repo/api test:unit -- -t "verify email"

# By file path
pnpm --filter @repo/api test:unit -- auth

# Watch mode
pnpm --filter @repo/api test:watch
```

### Playwright (E2E)

```sh
# By project (web, admin, artist, api)
pnpm --filter @repo/e2e test:e2e -- --project=web

# By file name
pnpm --filter @repo/e2e test:e2e -- auth

# UI mode
pnpm --filter @repo/e2e test:e2e:ui

# Debug mode
pnpm --filter @repo/e2e test:e2e:debug
```

## How tests are structured

### Unit tests (`apps/api/**/*.spec.ts`)

Co-located with source code, tested via NestJS testing utilities. Use Vitest with SWC (decorator support for NestJS DI). `createPrismaMock()` from `apps/api/src/testing` mocks Prisma, and `createMockProviders()` from `@repo/testing` mocks NestJS providers.

```ts
// Example pattern
describe('VerifyEmailHandler', () => {
  it('should verify a user email', async () => { ... })
})
```

Vitest globals (`describe`, `it`, `expect`) are available without imports.

### Integration tests (`apps/api/integration/*.int-spec.ts`)

Test NestJS modules end-to-end with a mocked Prisma and BullMQ. Uses the `createIntegrationApp()` helper from `apps/api/integration/test-utils.ts`. Files use the `.int-spec.ts` extension and are discovered by a separate vitest config.

```ts
// Example pattern
describe('AuthController (e2e)', () => {
  it('POST /auth/register', async () => { ... })
})
```

### E2E tests (`apps/e2e/src/**/*.spec.ts`)

Playwright tests organized by app in subdirectories: `web/`, `admin/`, `artist/`, `api/`. Each maps to a Playwright project in `playwright.config.ts` with its own base URL.

**Prerequisites:** Docker Compose stack running (web ~3000, API ~8000, MailHog ~8025). Do not use `pnpm dev` for E2E.

**Shared helpers:**

- `apps/e2e/src/web/fixtures/authenticated-user.helper.ts` — `createVerifiedUser()` (register + MailHog OTP + verify)
- `apps/e2e/src/web/fixtures/authenticated-user.fixture.ts` — `test.extend` with `verifiedUser` for specs that only need a logged-in session
- `apps/e2e/src/web/fixtures/library-content.helper.ts` — `ensureLibraryReady()`, `createArtist()`, `createAlbumWithTrack()`, etc.
- `apps/e2e/src/web/test-data.helper.ts` — unique names, `TEST_AUDIO_PATH`, `TEST_IMAGE_PATH`

**Web specs (`apps/e2e/src/web/`):**

| File                                                           | Coverage                               |
| -------------------------------------------------------------- | -------------------------------------- |
| `auth.spec.ts`, `registration.spec.ts`, `verify-email.spec.ts` | Auth lifecycle                         |
| `auth-edge-cases.spec.ts`, `password-reset.spec.ts`            | Session edge cases, password reset     |
| `library.spec.ts`, `navigation.spec.ts`                        | Library bootstrap, sidebar navigation  |
| `library-artists.spec.ts`                                      | Artist CRUD, detail controls           |
| `library-albums.spec.ts`                                       | Album list, create, play, edit, delete |
| `library-songs.spec.ts`                                        | Songs table, play, edit, delete        |
| `library-genres.spec.ts`                                       | Genre list and detail                  |
| `playlists.spec.ts`                                            | Playlists CRUD, pin, favorites         |
| `playback.spec.ts`, `queue.spec.ts`                            | Player, queue, sync                    |
| `listen-history.spec.ts`                                       | Listen history panel                   |
| `smoke.spec.ts`                                                | Landing, placeholders                  |

**API smoke (`apps/e2e/src/api/health.spec.ts`):** `GET /health`

- CI: one worker, two retries, forbids `.only`
- Local: four workers, no retries
- Upload-heavy suites use `test.describe.configure({ mode: 'serial' })` and 120s timeouts

## Coverage

```sh
pnpm test:coverage
```

Backend coverage uses v8 provider, exclusions for modules, DTOs, commands, queries.
