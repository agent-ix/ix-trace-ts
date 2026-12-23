import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, relative, resolve } from "node:path";

import { TemplateNotRecovered, recoverTitle } from "./template";

/** One `<testcase>`. */
export interface Row {
  symbol: string;
  file: string;
  outcome: "passed" | "failed" | "skipped";
  seconds: number;
  ids: string[];
  errors: { message?: string; name?: string; stack?: string }[];
}

/** One `<testsuite>`: the tests of one file. */
export interface Suite {
  name: string;
  rows: Row[];
}

function escapeXml(value: string): string {
  return value
    .replace(/[\0-\x08\v\f\x0E-\x1F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function attrs(values: Record<string, string | number>): string {
  return Object.entries(values)
    .map(([key, value]) => `${key}="${escapeXml(String(value))}"`)
    .join(" ");
}

function caseLines(r: Row): string[] {
  const lines = [
    `        <testcase ${attrs({ classname: r.symbol, file: r.file, name: r.symbol, time: r.seconds })}>`,
  ];
  if (r.ids.length > 0) {
    lines.push(
      `            <property ${attrs({ name: "trace", value: r.ids.join(",") })}/>`,
    );
  }
  if (r.outcome === "skipped") lines.push("            <skipped/>");
  if (r.outcome === "failed") {
    for (const e of r.errors) {
      lines.push(
        `            <failure ${attrs({ message: e.message ?? "", type: e.name ?? "Error" })}>${escapeXml(e.stack ?? e.message ?? "")}</failure>`,
      );
    }
    if (r.errors.length === 0) lines.push("            <failure/>");
  }
  lines.push("        </testcase>");
  return lines;
}

function render(title: string, suites: Suite[]): string {
  const all = suites.flatMap((s) => s.rows);
  const count = (rows: Row[], outcome: Row["outcome"]) =>
    rows.filter((r) => r.outcome === outcome).length;
  const time = (rows: Row[]) => rows.reduce((sum, r) => sum + r.seconds, 0);
  const lines = [
    '<?xml version="1.0" encoding="UTF-8" ?>',
    `<testsuites ${attrs({ name: title, tests: all.length, failures: count(all, "failed"), errors: 0, time: time(all) })}>`,
  ];
  for (const { name, rows } of suites) {
    lines.push(
      `    <testsuite ${attrs({
        name,
        timestamp: new Date().toISOString(),
        hostname: hostname(),
        tests: rows.length,
        failures: count(rows, "failed"),
        errors: 0,
        skipped: count(rows, "skipped"),
        time: time(rows),
      })}>`,
      ...rows.flatMap(caseLines),
      "    </testsuite>",
    );
  }
  lines.push("</testsuites>");
  return `${lines.join("\n")}\n`;
}

/**
 * Delete the JUnit file an earlier run left. Called when a run starts, so that a
 * run that is refused or dies leaves none to be taken for its own.
 */
export function removeJunit(
  root: string,
  outputFile: string | undefined,
): void {
  if (outputFile) rmSync(resolve(root, outputFile), { force: true });
}

/**
 * Write the JUnit file, `outputFile` resolved against `root`. Returns the line
 * to log: where the file went, or the XML itself when there is no `outputFile`.
 */
export function writeJunit(
  title: string,
  suites: Suite[],
  root: string,
  outputFile: string | undefined,
): string {
  const text = render(title, suites);
  if (!outputFile) return text;
  const target = resolve(root, outputFile);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
  return `JUNIT report written to ${target}`;
}

/** `path` relative to `root`, `/`-separated. */
export function relativePath(root: string, path: string): string {
  return relative(root, path).split("\\").join("/");
}

export function readSource(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}

/**
 * The symbol of a test: its title as written in source. `name` is the title the
 * runner reports and `each` whether it came from an `each` template. Throws
 * `TemplateNotRecovered` when the template of an `each` cannot be read.
 */
export function symbolOf(
  name: string,
  each: boolean,
  location: { line: number; column: number } | null | undefined,
  source: string | undefined,
): string {
  if (!location || source === undefined) {
    if (each) {
      throw new TemplateNotRecovered(
        "the registration location or source is unavailable",
      );
    }
    return name;
  }
  try {
    return recoverTitle(source, location.line, location.column, name, each);
  } catch (error) {
    // A plain title held in a variable is the registered title itself.
    if (each || !(error instanceof TemplateNotRecovered)) throw error;
    return name;
  }
}
