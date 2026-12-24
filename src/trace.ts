import { type RunnerTestCase, TestRunner } from "vitest";

import { attribution } from "./attribution";
import {
  attributionError,
  callText,
  emissionEnabled,
  lateCall,
  strayCall,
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

/**
 * The test vitest says is running, which is all there is to go by where the
 * setup file has not run: in a browser, or without TraceReporter.
 */
function observedTest(): RunnerTestCase | string {
  const observed = TestRunner.getCurrentTest();
  if (observed === undefined) return strayCall([]);
  if (!overlaps(observed)) return observed;
  return `was called in the concurrent test observed as "${observed.name}", which needs the setup file TraceReporter adds. Add TraceReporter to the vitest reporters; concurrent tests in browser mode are unsupported.`;
}

/** The test the caller belongs to, or why there is none. */
function callingTest(): RunnerTestCase | string {
  const state = attribution();
  if (state === undefined) return observedTest();
  const attempt = state.context.getStore();
  if (attempt === undefined) {
    return strayCall([...state.running].map(({ test }) => test.name));
  }
  const { test, finished } = attempt;
  return finished ? lateCall(test.name, test.file.name) : test;
}

/** Refuse a call, in a way that fails the run even if the error is caught. */
function refuse(message: string): never {
  const error = attributionError(message);
  const failures = attribution()?.failures;
  if (failures) failures.push(message);
  // No suite is running to carry the message, so vitest's report of unhandled
  // errors does.
  else void Promise.reject(error);
  throw error;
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
  if (typeof test === "string") refuse(`${callText(ids)} ${test}`);
  setDeclaredIds(test, [...declaredIds(test), ...ids]);
}
