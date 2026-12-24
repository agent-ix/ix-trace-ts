/** What the runner puts on a jest environment's global while emission is on. */
export interface Channel {
  /**
   * Declare `ids` for the test whose async context makes the call. Returns why
   * that is not possible, or undefined when it was done.
   */
  declare(ids: string[]): string | undefined;
}

// Symbol.for, because the runner and the test file are in different realms.
const KEY = Symbol.for("@agent-ix/ix-trace-ts/jest");

export function channelOf(global: object): Channel | undefined {
  return (global as { [KEY]?: Channel })[KEY];
}

export function openChannel(global: object, channel: Channel): void {
  (global as { [KEY]?: Channel })[KEY] = channel;
}

/** The remedy for a test file that did not run under this package's runner. */
export const RUNNER_REMEDY =
  'Set testRunner to "@agent-ix/ix-trace-ts/jest/runner" in the jest configuration.';

/** The remedy for a run whose ids no reporter would write. */
export const REPORTER_REMEDY =
  'Add "@agent-ix/ix-trace-ts/jest/reporter" to reporters in the jest configuration.';

/** Set by the reporter; worker processes inherit it, so the runner can tell. */
export const REPORTER_ENV = "QUIRE_TRACE_JEST_REPORTER";

/** The parts of a jest `AssertionResult` that are read, and the ids added to it. */
export interface CaseResult {
  title: string;
  ancestorTitles: string[];
  status: string;
  duration?: number | null;
  failureMessages: string[];
  location?: { line: number; column: number } | null;
  /** Added by the runner. */
  quireTraceIds?: string[];
}

/** The parts of a jest `TestResult` that are read, and what the runner adds. */
export interface FileResult {
  testFilePath: string;
  testExecError?: unknown;
  skipped?: boolean;
  testResults: CaseResult[];
  /** Added by the runner: calls no test could be found for. */
  quireTraceFailures?: string[];
}
