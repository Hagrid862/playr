/**
 * Publishes `pnpm outdated` as information: outdated and deprecated packages are
 * listed in the job summary and never fail the build. Only a report that could
 * not be produced does.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * `pnpm outdated` exits with 1 both when it finds outdated packages and when it
 * fails, so the exit code is only trusted together with the output.
 */
export function parseOutdated({ status, stdout, stderr }) {
  const fail = () => {
    const output = `${stdout ?? ""}\n${stderr ?? ""}`.trim();
    throw new Error(
      `pnpm outdated failed (exit ${status}): ${output || "no output"}`,
    );
  };

  if (status !== 0 && status !== 1) fail();

  let report;
  try {
    report = JSON.parse(stdout);
  } catch {
    fail();
  }

  const entries = Object.entries(report ?? {});
  const isPackage = ([, value]) => typeof value?.latest === "string";
  if (!entries.every(isPackage)) fail();
  if (status === 1 && entries.length === 0) fail();

  return entries
    .map(([name, value]) => ({
      name,
      current: value.current ?? "not installed",
      latest: value.latest,
      deprecated: value.isDeprecated === true,
      usedBy: (value.dependentPackages ?? []).map((pkg) => pkg.name).sort(),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function renderReport(packages) {
  const deprecated = packages.filter((pkg) => pkg.deprecated);
  const lines = [
    "## Outdated packages",
    "",
    `${packages.length} outdated or deprecated, ${deprecated.length} deprecated. This report does not block the build.`,
  ];
  if (packages.length > 0) {
    lines.push(
      "",
      "| Package | Current | Latest | Deprecated | Used by |",
      "| --- | --- | --- | --- | --- |",
      ...packages.map(
        (pkg) =>
          `| ${pkg.name} | ${pkg.current} | ${pkg.latest} | ${pkg.deprecated ? "yes" : ""} | ${pkg.usedBy.join(", ")} |`,
      ),
    );
  }
  return `${lines.join("\n")}\n`;
}

function main() {
  const result = spawnSync("pnpm", ["outdated", "-r", "--format", "json"], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;

  const packages = parseOutdated(result);
  const report = renderReport(packages);
  process.stdout.write(report);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  }
  for (const pkg of packages.filter((entry) => entry.deprecated)) {
    process.stdout.write(`::warning::${pkg.name} is deprecated\n`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main();
}
