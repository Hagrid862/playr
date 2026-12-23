# Playr - AI Agent Guide

## Architecture

**Monorepo** powered by Turborepo. Key apps:

- `apps/api` - NestJS backend with CQRS pattern
- `apps/web` - TanStack Router + React frontend
- `apps/e2e` - Playwright end-to-end tests

**API Pattern**: CQRS with `@nestjs/cqrs`. Commands in `features/*/commands/`, queries in `features/*/queries/`. Example: [`apps/api/src/features/auth/commands/impl/login.command.ts`](apps/api/src/features/auth/commands/impl/login.command.ts) and [`apps/api/src/features/auth/commands/handlers/login.handler.ts`](apps/api/src/features/auth/commands/handlers/login.handler.ts).

**Shared Module**: [`apps/api/src/shared/shared.module.ts`](apps/api/src/shared/shared.module.ts) provides global services (Prisma, guards, repositories) with `@Global()`.

**Real-time**: Playback state syncs via Socket.IO namespace `/playback` with optimistic locking. See [`apps/api/src/features/playback/docs.md`](apps/api/src/features/playback/docs.md).

## Development Workflow

Name issue branches `{issue-id}-{issue-name-with-dashes}`. Use lowercase, drop diacritics, and separate words with hyphens. For example, `PLA-11` and `Odzyskiwanie hasła i rejestracja` become `pla-11-odzyskiwanie-hasla-i-rejestracja`.

**Start**: the app runs in Docker Compose. Agents never run `pnpm dev` or `pnpm dev:host` (`.cursor/rules/never-run-pnpm-dev.mdc`).

**Testing**:

- Unit: `pnpm test:unit` (vitest)
- Integration: `pnpm test:integration` (vitest with mocked Prisma)
- E2E: `pnpm test:e2e` (Playwright)

**Prisma**: `pnpm prisma:generate` before type checks. Schema in `packages/db/prisma/`. Name new migrations (`pnpm prisma:migrate --name ...`) and leave applied ones unchanged.

**Shared types**: `apps/web` never imports `@repo/db`. Enums and record types it needs live in `packages/contracts/src/database`; `apps/api/src/common/database-contracts.spec.ts` checks them against Prisma.

**Build**: `pnpm build` (turbo runs all apps).

## Key Patterns

**API Testing** (from `.cursor/rules/api-testing.mdc`):

- Unit tests: `createMock<T>()` and `DeepMocked<T>` from `@repo/testing/nestjs`
- Builders: `trackBuilder`, `albumBuilder`, `userBuilder` from `@repo/testing`
- Integration: `createIntegrationApp()` from `apps/api/integration/test-utils`

**Web Testing** (from `.cursor/rules/web-testing.mdc`):

- Co-locate `*.test.ts` with source
- Use `customRender` or `customRenderWithRouter` from `@repo/testing/web`
- Zustand: `vi.mocked(usePlayerStore).mockReturnValue(createPlayerStoreMock({...}))`

**Web State**: Zustand stores in `apps/web/src/stores/`. Player store uses action modules: [`apps/web/src/stores/player-store/player-store.actions.playback.ts`](apps/web/src/stores/player-store/player-store.actions.playback.ts).

**API Client**: [`apps/web/src/lib/api-client.ts`](apps/web/src/lib/api-client.ts) handles JWT refresh automatically.

**Environment**: Copy `.env.example` to `.env`. Docker services: Postgres, Redis, MinIO, Mailhog.

## External Services

- **Database**: PostgreSQL (via Prisma)
- **Cache/Queue**: Redis (BullMQ for background jobs)
- **Storage**: MinIO (S3-compatible)
- **Email**: Mailhog (dev) / SMTP (prod)

## Code Generation

- API routes: TanStack Router file-based routing in `apps/web/src/routes/`
- Run `pnpm run build` to regenerate `routeTree.gen.ts`

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:

- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
