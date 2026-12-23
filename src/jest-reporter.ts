import { stripVTControlCharacters } from "node:util";

import { emissionEnabled, isAttributionError, isSetupError } from "./emit";
import {
  type CaseResult,
  type FileResult,
  REPORTER_ENV,
  RUNNER_REMEDY,
} from "./jest-channel";
import {
  type Row,
  type Suite,
  readSource,
  relativePath,
  removeJunit,
  symbolOf,
  writeJunit,
} from "./junit";
import { offsetOf } from "./template";

export interface JestTraceReporterOptions {
  /** Where the JUnit file is written, relative to jest's `rootDir`. */
  outputFile?: string;
}

/**
 * jest reporter. While `QUIRE_TRACE_EMIT=1` it writes the JUnit file with the
 * `trace` property of each test. Otherwise it does nothing.
 */
export default class JestTraceReporter {
  private failure: Error | undefined;

  constructor(
    private readonly globalConfig: { rootDir: string },
    private readonly options: JestTraceReporterOptions = {},
  ) {
    if (emissionEnabled()) process.env[REPORTER_ENV] = "1";
  }

  onRunStart(): void {
    if (!emissionEnabled()) return;
    removeJunit(this.globalConfig.rootDir, this.options.outputFile);
  }

  onRunComplete(
    _contexts: unknown,
    results: { testResults: FileResult[] },
  ): void {
    this.failure = undefined;
    if (!emissionEnabled()) return;
    const root = this.globalConfig.rootDir;
    const suites: Suite[] = [];
    const failures = new Set<string>();
    for (const result of results.testResults) {
      // The configuration is wrong for every file alike, so it is said once.
      if (isSetupError(result.testExecError)) {
        failures.add(result.testExecError.message);
        continue;
      }
      const file = relativePath(root, result.testFilePath);
      const source = readSource(result.testFilePath);
      const rows: Row[] = [];
      // A file jest could not run at all has an error and no results.
      const ran = result.testResults.length > 0 || !result.testExecError;
      if (ran && !result.skipped && result.quireTraceFailures === undefined) {
        failures.add(
          `${file} did not run under this package's runner. ${RUNNER_REMEDY}`,
        );
        continue;
      }
      // A call that stops the file from loading leaves only the file's error.
      if (isAttributionError(result.testExecError)) {
        failures.add(`${file}: ${result.testExecError.message}`);
      }
      for (const message of result.quireTraceFailures ?? []) {
        failures.add(`${file}: ${message}`);
      }
      for (const testCase of result.testResults) {
        try {
          rows.push(row(testCase, file, source));
        } catch (error) {
          failures.add(
            `cannot name test "${testCase.title}" in ${file}: ${(error as Error).message}`,
          );
        }
      }
      suites.push({ name: file, rows });
    }
    if (failures.size > 0) {
      const message = [...failures].map((f) => `ix-trace-ts: ${f}`).join("\n");
      process.stderr.write(`${message}\n`);
      this.failure = new Error(message);
      return;
    }
    const written = writeJunit(
      "jest tests",
      suites,
      root,
      this.options.outputFile,
    );
    process.stderr.write(`${written}\n`);
  }

  /** jest exits with a failure when this returns an error. */
  getLastError(): Error | undefined {
    return this.failure;
  }
}

function row(
  testCase: CaseResult,
  file: string,
  source: string | undefined,
): Row {
  const { title, status, location, duration, failureMessages } = testCase;
  // jest places an `each` registration on the parenthesis that opens its title
  // call, and every other registration on the name before the parenthesis.
  const each =
    !!location &&
    source?.[offsetOf(source, location.line, location.column)] === "(";
  return {
    symbol: symbolOf(title, each, location, source),
    file,
    outcome: status === "passed" || status === "failed" ? status : "skipped",
    seconds: (duration ?? 0) / 1000,
    ids: testCase.quireTraceIds ?? [],
    errors: failureMessages.map((text) => {
      const stack = stripVTControlCharacters(text);
      return { message: stack.split("\n", 1)[0], stack };
    }),
  };
}
