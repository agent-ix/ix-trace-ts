import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type {
  JUnitReporter,
  Reporter,
  TestCase,
  TestModule,
  Vitest,
} from "vitest/node";

import { FAILURES_META_KEY } from "./attribution";
import { emissionEnabled, isAttributionError } from "./emit";
import {
  type Row,
  type Suite,
  readSource,
  relativePath,
  removeJunit,
  symbolOf,
  writeJunit,
} from "./junit";
import { declaredIds } from "./trace";

/** The setup file next to this module: `setup.ts` in source, `setup.js` built. */
const here = fileURLToPath(import.meta.url);
const SETUP_FILE = join(dirname(here), `setup${extname(here)}`);

export interface TraceReporterOptions {
  /** Where the JUnit file is written; defaults to vitest's `outputFile` config. */
  outputFile?: string;
}

/**
 * Vitest reporter. Without `QUIRE_TRACE_EMIT=1` it is vitest's own JUnit
 * reporter. With it, it writes the JUnit file itself, adding the `trace`
 * property declared by `trace()` and naming each case by its source symbol.
 */
export class TraceReporter implements Reporter {
  private plain: JUnitReporter | undefined;
  private ctx: Vitest | undefined;

  constructor(private readonly options: TraceReporterOptions = {}) {}

  async onInit(ctx: Vitest): Promise<void> {
    this.ctx = ctx;
    if (!emissionEnabled()) {
      // Loaded here so test workers that import `trace` never load vitest/node.
      const { JUnitReporter } = await import("vitest/node");
      this.plain = new JUnitReporter(this.options);
      await this.plain.onInit(ctx);
      return;
    }
    this.removeOutput(ctx);
    // Workers read this to attach the registration location to each task.
    ctx.config.includeTaskLocation = true;
    for (const project of ctx.projects) {
      project.config.includeTaskLocation = true;
      const { setupFiles, browser } = project.config;
      // The setup file needs node:async_hooks, which a browser does not have.
      if (!browser?.enabled && !setupFiles.includes(SETUP_FILE)) {
        setupFiles.unshift(SETUP_FILE);
      }
    }
  }

  /** In watch mode a run starts many times after one `onInit`. */
  onTestRunStart(): void {
    if (this.ctx && !this.plain) this.removeOutput(this.ctx);
  }

  private outputFile(ctx: Vitest): string | undefined {
    return this.options.outputFile ?? configuredOutput(ctx);
  }

  private removeOutput(ctx: Vitest): void {
    removeJunit(ctx.config.root, this.outputFile(ctx));
  }

  async onTestRunEnd(
    testModules: ReadonlyArray<TestModule>,
    unhandledErrors: ReadonlyArray<unknown>,
  ): Promise<void> {
    const ctx = this.ctx;
    if (this.plain) {
      await this.plain.onTestRunEnd(testModules);
      return;
    }
    if (!ctx) return;
    const root = ctx.config.root;
    const suites: Suite[] = [];
    const failures: string[] = [];
    const refused = new Set<string>();
    for (const mod of testModules) {
      const file = relativePath(root, mod.moduleId);
      const source = readSource(mod.moduleId);
      const rows: Row[] = [];
      for (const message of attributionFailures(mod)) {
        refused.add(message);
        failures.push(`ix-trace-ts: ${file}: ${message}`);
      }
      for (const test of mod.children.allTests()) {
        try {
          rows.push(row(test, file, source));
        } catch (error) {
          failures.push(
            `ix-trace-ts: cannot name test "${test.name}" in ${file}: ${(error as Error).message}`,
          );
        }
      }
      suites.push({ name: file, rows });
    }
    // Calls refused while no suite was running to carry them.
    for (const { message } of unhandledErrors.filter(isAttributionError)) {
      if (refused.has(message)) continue;
      refused.add(message);
      failures.push(`ix-trace-ts: ${message}`);
    }
    if (failures.length > 0) {
      for (const message of failures) ctx.logger.error(message);
      process.exitCode = 1;
      return;
    }
    ctx.logger.log(
      writeJunit("vitest tests", suites, root, this.outputFile(ctx)),
    );
  }
}

/** The `trace()` calls in a file that no test could be found for. */
function attributionFailures(mod: TestModule): string[] {
  const recorded = (mod.meta() as Record<string, unknown>)[FAILURES_META_KEY];
  if (Array.isArray(recorded)) return recorded as string[];
  // A call that stops the file from loading leaves only the file's error.
  return mod
    .errors()
    .filter(isAttributionError)
    .map(({ message }) => message);
}

function configuredOutput(ctx: Vitest): string | undefined {
  const out = ctx.config.outputFile as
    | string
    | Record<string, string>
    | undefined;
  return typeof out === "string" ? out : out?.junit;
}

function row(test: TestCase, file: string, source: string | undefined): Row {
  const result = test.result();
  const diagnostic = test.diagnostic();
  const { each } = (test as unknown as { task: { each?: boolean } }).task;
  return {
    symbol: symbolOf(test.name, !!each, test.location, source),
    file,
    outcome:
      result.state === "passed" || result.state === "failed"
        ? result.state
        : "skipped",
    seconds: (diagnostic?.duration ?? 0) / 1000,
    ids: declaredIds({ meta: test.meta() }),
    errors: "errors" in result && result.errors ? [...result.errors] : [],
  };
}
