import { type RunnerTestCase, TestRunner } from "vitest";

import { attribution } from "./attribution";
import {
  BIND_REMEDY,
  LATE_REMEDY,
  attributionError,
  callText,
  emissionEnabled,
  quoted,
} from "./emit";

/** The key under which declared ids travel on a test's `meta`. */
export const TRACE_META_KEY = "quireTraceIds";

/** The distinct ids `test` has declared so far. */
export function declaredIds(test: { meta: object }): string[] {
  const ids = (test.meta as Record<string, unknown>)[TRACE_META_KEY];
  return Array.isArray(ids) ? [...(ids as string[])] : [];
}

/** Replace the ids `test` has declared; no ids leaves no key. */
export function setDeclaredIds(test: { meta: object }, ids: string[]): void {
  const meta = test.meta as Record<string, unknown>;
  if (ids.length === 0) delete meta[TRACE_META_KEY];
  else meta[TRACE_META_KEY] = [...new Set(ids)];
}

/** Could another test be running at the same time as `test`? */
function overlaps(test: RunnerTestCase): boolean {
  if (test.concurrent) return true;
  for (let suite = test.suite; suite; suite = suite.suite) {
    if (suite.concurrent) return true;
  }
  return false;
}

/** The test the caller belongs to, or why there is none. */
function callingTest(): RunnerTestCase | string {
  const state = attribution();
  const attempt = state?.current();
  if (attempt?.finished) {
    return `was called after its test "${attempt.test.name}" had finished. ${LATE_REMEDY}`;
  }
  if (attempt) return attempt.test;
  // Outside every async context vitest's own slot still names the running
  // test, and is right as long as only one test can be running.
  const observed = TestRunner.getCurrentTest();
  if (observed && !overlaps(observed)) return observed;
  const names = [...(state?.running ?? [])].map(({ test }) => test.name);
  if (names.length > 0) {
    return `was called outside the async context of any test while concurrent tests were running (${quoted(names)}), so its test cannot be told. ${BIND_REMEDY}`;
  }
  if (observed === undefined) {
    return "was called outside a running test. Call trace() in the test body.";
  }
  return `was called in the concurrent test observed as "${observed.name}", which needs the setup file TraceReporter adds. Add TraceReporter to the vitest reporters; concurrent tests in browser mode are unsupported.`;
}

/**
 * Declare the requirement ids the running test verifies.
 *
 * Does nothing unless `QUIRE_TRACE_EMIT=1`. The ids go to the test whose async
 * execution context makes the call, so concurrent tests each keep their own.
 * When no test can be found for the call it throws, and the reporter fails the
 * run even if the error is caught.
 */
export function trace(...ids: string[]): void {
  if (!emissionEnabled()) return;
  const test = callingTest();
  if (typeof test === "string") {
    const message = `${callText(ids)} ${test}`;
    attribution()?.failures.push(message);
    throw attributionError(message);
  }
  setDeclaredIds(test, [...declaredIds(test), ...ids]);
}
