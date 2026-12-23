import type { RunnerTestCase } from "vitest";

/** One attempt at a test: a retried or repeated test has several. */
export interface Attempt {
  test: RunnerTestCase;
  finished: boolean;
}

/** What the setup file knows about the running tests of a worker. */
export interface Attribution {
  /** The attempt whose async execution context the caller is in. */
  current(): Attempt | undefined;
  /** Attempts started and not finished. */
  running: Set<Attempt>;
  /** Calls no test could be found for, reported when the file ends. */
  failures: string[];
}

/** The key under which a file's `meta` carries its attribution failures. */
export const FAILURES_META_KEY = "quireTraceFailures";

// On globalThis, because the setup file and the module a test imports can be
// two instances of this module.
const KEY = Symbol.for("@agent-ix/ix-trace-ts/vitest");
const holder = globalThis as { [KEY]?: Attribution };

export function attribution(): Attribution | undefined {
  return holder[KEY];
}

export function installAttribution(state: Attribution): void {
  holder[KEY] = state;
}
