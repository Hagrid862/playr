import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";

/**
 * Created before migrations had to be named. Prisma records applied migrations
 * by directory name, so these stay as they are. Do not add to this list.
 */
const UNNAMED = new Set([
  "20260131110738",
  "20260204195235",
  "20260209134834",
  "20260212190402",
  "20260214110423",
  "20260214110449",
  "20260217134557",
  "20260217134647",
  "20260414095747",
  "20260514174243",
  "20260514174902",
  "20260515180000",
  "20260528084712",
]);

const migrations = readdirSync(
  new URL("../prisma/migrations/", import.meta.url),
  { withFileTypes: true },
)
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

test("new migrations are named", () => {
  const unnamed = migrations.filter(
    (name) => !UNNAMED.has(name) && !/^\d{14}_[a-z0-9]+(_[a-z0-9]+)*$/.test(name),
  );

  assert.deepEqual(
    unnamed,
    [],
    "Name a new migration: pnpm prisma:migrate --name add_something",
  );
});

test("applied migrations keep their directory names", () => {
  assert.deepEqual(
    [...UNNAMED].filter((name) => !migrations.includes(name)),
    [],
  );
});
