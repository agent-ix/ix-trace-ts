import { execFile, execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

export const exec = promisify(execFile);

const here = dirname(fileURLToPath(import.meta.url));
export const REPO = resolve(here, "../..");
export const SRC = join(REPO, "src/vitest.ts");
export const IMPL = join(REPO, "src/index.ts");
const VITEST = join(REPO, "node_modules/vitest/vitest.mjs");
const JEST = join(REPO, "node_modules/jest/bin/jest.js");

export type Emit = "1" | "0" | "true" | undefined;

export interface RunOptions {
  /** Value of QUIRE_TRACE_EMIT for the run; undefined leaves it unset. */
  emit?: Emit;
  /** Use vitest's own junit reporter instead of this package's reporter. */
  plain?: boolean;
  /** Use the config file the project already has, and nothing above. */
  ownConfig?: boolean;
  /** Extra `test` config, as source text of an object literal body. */
  testConfig?: string;
}

export interface Case {
  name: string;
  classname: string;
  file: string;
  trace: string[];
  outcome: "pass" | "fail" | "skip";
  body: string;
}

export interface Run {
  dir: string;
  code: number;
  output: string;
  xml: string | undefined;
  cases: Case[];
}

const unescapeXml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

function attributes(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of text.matchAll(/([\w:-]+)="([^"]*)"/g))
    out[m[1]] = unescapeXml(m[2]);
  return out;
}

export function parseCases(xml: string): Case[] {
  const cases: Case[] = [];
  for (const m of xml.matchAll(
    /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g,
  )) {
    const attrs = attributes(m[1]);
    const body = m[3] ?? "";
    const trace: string[] = [];
    for (const p of body.matchAll(/<property\b([^>]*?)\/?>/g)) {
      const a = attributes(p[1]);
      if (a.name === "trace")
        trace.push(...a.value.split(/[\s,]+/).filter(Boolean));
    }
    cases.push({
      name: attrs.name,
      classname: attrs.classname,
      file: attrs.file,
      trace,
      outcome: /<failure\b|<error\b/.test(body)
        ? "fail"
        : /<skipped\b/.test(body)
          ? "skip"
          : "pass",
      body,
    });
  }
  return cases;
}

/** Write a fixture project into a fresh temp dir. Files map path to source text. */
export function makeProject(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "ix-trace-ts-"));
  for (const [path, text] of Object.entries(files)) {
    const target = join(dir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(
      target,
      text.replaceAll("__SRC__", SRC).replaceAll("__IMPL__", IMPL),
    );
  }
  return dir;
}

export function removeProject(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}

/** The environment of a fixture run: emission only as asked, no inherited switch. */
function fixtureEnv(emit: Emit): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.QUIRE_TRACE_EMIT;
  delete env.CI;
  // Set by the vitest these tests run in; a fixture's runner sets its own.
  delete env.NODE_ENV;
  env.VITE_CONFIG_NATIVE_IGNORE_WARNING = "true";
  if (emit !== undefined) env.QUIRE_TRACE_EMIT = emit;
  return env;
}

/** Run a test runner in `dir` and read the `junit.xml` it leaves there. */
function runRunner(dir: string, args: string[], emit: Emit): Promise<Run> {
  return new Promise((done) => {
    execFile(
      process.execPath,
      args,
      { env: fixtureEnv(emit), cwd: dir, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => {
        let xml: string | undefined;
        try {
          xml = readFileSync(join(dir, "junit.xml"), "utf8");
        } catch {
          xml = undefined;
        }
        done({
          dir,
          code: error ? ((error as { code?: number }).code ?? 1) : 0,
          output: stdout + stderr,
          xml,
          cases: xml ? parseCases(xml) : [],
        });
      },
    );
  });
}

/** Run vitest in a subprocess over an existing fixture project. */
export function runVitest(dir: string, options: RunOptions = {}): Promise<Run> {
  const reporter = options.plain
    ? `["junit", { outputFile: "junit.xml" }]`
    : `new TraceReporter({ outputFile: "junit.xml" })`;
  if (!options.ownConfig) {
    writeFileSync(
      join(dir, "vitest.config.mts"),
      `import { TraceReporter } from ${JSON.stringify(SRC)};
export default { test: { reporters: [${reporter}], ${options.testConfig ?? ""} } };
`,
    );
  }
  return runRunner(
    dir,
    [VITEST, "run", "--root", dir, "--allowOnly"],
    options.emit,
  );
}

/** Make this package importable by its name in `dir`, as its built `dist/`. */
export function linkPackage(dir: string): void {
  mkdirSync(join(dir, "node_modules/@agent-ix"), { recursive: true });
  symlinkSync(REPO, join(dir, "node_modules/@agent-ix/ix-trace-ts"), "dir");
}

export interface JestOptions {
  emit?: Emit;
  /** Leave the package's runner out of the configuration. */
  withoutRunner?: boolean;
  /** Leave the package's reporter out as well: jest as it ships. */
  plain?: boolean;
  /** Extra command line arguments. */
  args?: string[];
}

/** Run jest in a subprocess over an existing fixture project. */
export function runJest(dir: string, options: JestOptions = {}): Promise<Run> {
  const config: Record<string, unknown> = {
    transform: { "\\.ts$": "<rootDir>/transform.cjs" },
  };
  if (!options.plain) {
    config.reporters = [
      "default",
      ["@agent-ix/ix-trace-ts/jest/reporter", { outputFile: "junit.xml" }],
    ];
    if (!options.withoutRunner)
      config.testRunner = "@agent-ix/ix-trace-ts/jest/runner";
  }
  writeFileSync(join(dir, "jest.config.json"), JSON.stringify(config));
  // jest has no TypeScript of its own: strip the types, keep a source map.
  writeFileSync(
    join(dir, "transform.cjs"),
    `const ts = require(${JSON.stringify(join(REPO, "node_modules/typescript"))});
exports.process = (source, fileName) => ({
  code: ts.transpileModule(source, {
    fileName,
    compilerOptions: { module: "commonjs", target: "es2022", inlineSourceMap: true },
  }).outputText,
});
`,
  );
  return runRunner(
    dir,
    [JEST, "--config", "jest.config.json", ...(options.args ?? [])],
    options.emit,
  );
}

/** Write files, run jest once, remove the project. */
export async function runJestSuite(
  files: Record<string, string>,
  options: JestOptions = {},
): Promise<Run> {
  const dir = makeProject(files);
  linkPackage(dir);
  try {
    return await runJest(dir, options);
  } finally {
    removeProject(dir);
  }
}

/** Write files, run vitest once, remove the project. */
export async function runSuite(
  files: Record<string, string>,
  options: RunOptions = {},
): Promise<Run> {
  const dir = makeProject(files);
  try {
    return await runVitest(dir, options);
  } finally {
    removeProject(dir);
  }
}

export const header = `import { TestRunner, describe, expect, it, test } from "vitest";
import { trace } from "__SRC__";
`;

const TSC = join(REPO, "node_modules/typescript/bin/tsc");

/** Type-check one fixture file; `code` is tsc's exit status, `out` its diagnostics. */
export function typeCheck(
  dir: string,
  file: string,
  flags: string[] = [],
): Promise<{ code: number; out: string }> {
  return new Promise((done) => {
    execFile(
      process.execPath,
      [
        TSC,
        "--noEmit",
        "--strict",
        "--skipLibCheck",
        "--module",
        "esnext",
        "--moduleResolution",
        "bundler",
        "--target",
        "esnext",
        "--types",
        "node",
        "--typeRoots",
        join(REPO, "node_modules/@types"),
        ...flags,
        join(dir, file),
      ],
      (error, stdout, stderr) =>
        done({
          code: error ? ((error as { code?: number }).code ?? 1) : 0,
          out: stdout + stderr,
        }),
    );
  });
}

export interface Compiled {
  code: number;
  out: string;
}

/**
 * Compile fixture files with tsc to CommonJS next to a copy of the construct's
 * source (written by the caller as `implementing.ts`), then run `main.js` under
 * node.
 */
export function compileAndRun(
  dir: string,
  options: { experimental?: boolean; nodeArgs?: string[] } = {},
): Promise<Compiled> {
  return new Promise((done) => {
    const flags = options.experimental ? ["--experimentalDecorators"] : [];
    execFile(
      process.execPath,
      [
        TSC,
        "--strict",
        "--skipLibCheck",
        "--target",
        "es2022",
        "--module",
        "commonjs",
        "--outDir",
        join(dir, "out"),
        "--types",
        "node",
        "--typeRoots",
        join(REPO, "node_modules/@types"),
        ...flags,
        join(dir, "main.ts"),
        join(dir, "implementing.ts"),
      ],
      (compileError, compileOut, compileErr) => {
        if (compileError) {
          done({ code: 1, out: `tsc: ${compileOut}${compileErr}` });
          return;
        }
        execFile(
          process.execPath,
          [...(options.nodeArgs ?? []), join(dir, "out/main.js")],
          (error, stdout, stderr) =>
            done({
              code: error ? ((error as { code?: number }).code ?? 1) : 0,
              out: stdout + stderr,
            }),
        );
      },
    );
  });
}

/** True when `cmd --version` runs, so a test can skip when a tool is absent. */
export function hasTool(cmd: string): boolean {
  try {
    execFileSync(cmd, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** Every module specifier reachable from a built entry, following relative ones. */
export function reachable(entry: string, seen = new Set<string>()): string[] {
  if (seen.has(entry)) return [];
  seen.add(entry);
  const source = readFileSync(entry, "utf8");
  const direct = [
    ...source.matchAll(/\b(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g),
  ].map((m) => m[1]);
  return direct.flatMap((spec) =>
    spec.startsWith(".")
      ? [spec, ...reachable(resolve(dirname(entry), spec), seen)]
      : [spec],
  );
}

const MAX_BUFFER = 64 * 1024 * 1024;

/** `path::symbol` of every test quire reports in a project whose spec names no id. */
export async function extractorSymbols(dir: string): Promise<Set<string>> {
  const { stdout } = await exec(
    "quire",
    ["coverage", "--json", "--scope", dir],
    { maxBuffer: MAX_BUFFER },
  );
  const report = JSON.parse(stdout) as {
    untracked_symbols: { path: string; symbol: string }[];
  };
  return new Set(report.untracked_symbols.map((s) => `${s.path}::${s.symbol}`));
}

export interface Recorded {
  code: number;
  bound: string[];
  /** The one line quoin writes when an id is unmatched or no entry has one. */
  warning: string;
}

/** Record `junit.xml` with `quoin evidence record`. */
export function recordEvidence(dir: string, tool: string): Promise<Recorded> {
  const args = ["evidence", "record", "--suite", "SUITE-001", "--tool", tool];
  args.push("--adapter", "junit", "--results", "junit.xml", "--json");
  return new Promise((done, fail) => {
    execFile(
      "quoin",
      args,
      { cwd: dir, maxBuffer: MAX_BUFFER },
      (error, stdout, stderr) => {
        // Exit 1 still prints the outcome; anything else recorded nothing.
        const code = error ? error.code : 0;
        if (code !== 0 && code !== 1) return fail(error);
        const { bound } = JSON.parse(stdout) as { bound: string[] };
        done({ code, bound: bound.sort(), warning: stderr.trim() });
      },
    );
  });
}

/** Status of each criterion in the matrix quire computes for a project. */
export async function matrixStatus(
  dir: string,
): Promise<Record<string, string>> {
  const { stdout } = await exec(
    "quire",
    ["matrix", "--format", "tsv", "--scope", dir],
    { maxBuffer: MAX_BUFFER },
  );
  const [head, ...rows] = stdout
    .trimEnd()
    .split("\n")
    .map((line) => line.split("\t"));
  const criterion = head.indexOf("criterion");
  const status = head.indexOf("status");
  return Object.fromEntries(rows.map((r) => [r[criterion], r[status]]));
}

/** A requirement document with one criterion, verified by `Test`, per id given. */
export function requirement(id: string, criteria: string[]): string {
  return `---
id: ${id}
title: "Greeting"
type: FR
---

# ${id}: Greeting

## Description

The package SHALL greet a person by name.

## Acceptance Criteria

| ID | Criteria | Verification |
| --- | --- | --- |
${criteria.map((c) => `| ${c} | A name is greeted. | Test |`).join("\n")}

## Dependencies

None.
`;
}
