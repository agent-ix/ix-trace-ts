import type { AsyncLocalStorage } from "node:async_hooks";

import type { RunnerTestCase } from "vitest";

/** One attempt at a test: a retried or repeated test has several. */
export interface Attempt {
  test: RunnerTestCase;
  finished: boolean;
}

/**
 * What a worker knows about its running tests. There is one for all the files a
 * worker runs, so that work a file leaves behind still finds its own test.
 */
export interface Attribution {
  /** Holds the attempt whose async execution context the caller is in. */
  context: AsyncLocalStorage<Attempt>;
  /** Attempts started and not finished. */
  running: Set<Attempt>;
  /** Refused calls, while a file's suite runs to carry them to the reporter. */
  failures: string[] | undefined;
}

/** The key under which a file's `meta` carries its refused calls. */
export const FAILURES_META_KEY = "quireTraceFailures";

// On globalThis, because the setup file and the module a test imports can be
// two instances of this module.
const KEY = Symbol.for("@agent-ix/ix-trace-ts/vitest");
const holder = globalThis as { [KEY]?: Attribution };

export function attribution(): Attribution | undefined {
  return holder[KEY];
}

/** The worker's attribution, created by the first file that needs it. */
export function installAttribution(create: () => Attribution): Attribution {
  return (holder[KEY] ??= create());
}
