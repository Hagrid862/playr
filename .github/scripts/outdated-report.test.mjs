import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOutdated, renderReport } from "./outdated-report.mjs";

const report = JSON.stringify({
  zeta: { current: "1.0.0", latest: "2.0.0", dependentPackages: [] },
  alpha: {
    current: "2.1.3",
    latest: "2.1.3",
    isDeprecated: true,
    dependentPackages: [{ name: "@repo/api" }],
  },
});

test("lists outdated and deprecated packages", () => {
  const packages = parseOutdated({ status: 1, stdout: report });

  assert.deepEqual(
    packages.map((pkg) => [pkg.name, pkg.deprecated]),
    [
      ["alpha", true],
      ["zeta", false],
    ],
  );
  assert.match(renderReport(packages), /2 outdated or deprecated, 1 deprecated/);
  assert.match(
    renderReport(packages),
    /\| alpha \| 2\.1\.3 \| 2\.1\.3 \| yes \| @repo\/api \|/,
  );
});

test("accepts an empty report from a successful run", () => {
  assert.deepEqual(parseOutdated({ status: 0, stdout: "{}" }), []);
});

test("fails when the registry cannot be reached", () => {
  assert.throws(
    () =>
      parseOutdated({
        status: 1,
        stdout: " ERR_PNPM_META_FETCH_FAIL  GET https://registry.example: ...",
      }),
    /ERR_PNPM_META_FETCH_FAIL/,
  );
});

test("fails on output that is not an outdated report", () => {
  for (const result of [
    { status: 1, stdout: "{}" },
    { status: 1, stdout: "" },
    { status: 1, stdout: '{"error":{"code":"ERR_PNPM_UNKNOWN"}}' },
    { status: 2, stdout: report },
    { status: null, stdout: "" },
  ]) {
    assert.throws(() => parseOutdated(result), /pnpm outdated failed/);
  }
});
