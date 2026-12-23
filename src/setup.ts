// The vitest setup file TraceReporter adds to each project while emission is
// enabled. It runs each attempt at a test in an async context of its own, which
// is how trace() finds its test when several run at once.
import { AsyncLocalStorage } from "node:async_hooks";

import { type RunnerTestCase, aroundAll, aroundEach } from "vitest";

import {
  type Attempt,
  FAILURES_META_KEY,
  installAttribution,
} from "./attribution";
import { declaredIds, setDeclaredIds } from "./trace";

const state = installAttribution(() => ({
  context: new AsyncLocalStorage(),
  running: new Set(),
  failures: undefined,
}));

/** Per test: retries seen so far, and the ids held before the last attempt. */
const history = new WeakMap<
  RunnerTestCase,
  { retries: number; before: string[] }
>();

aroundEach(async (runTest, { task }) => {
  const test = task as RunnerTestCase;
  const retries = test.result?.retryCount ?? 0;
  const last = history.get(test);
  // A retry replaces the attempt before it, so that attempt's ids are dropped.
  const before =
    last && retries > last.retries ? last.before : declaredIds(test);
  history.set(test, { retries, before });
  setDeclaredIds(test, before);

  const attempt: Attempt = { test, finished: false };
  state.running.add(attempt);
  try {
    await state.context.run(attempt, runTest);
  } finally {
    attempt.finished = true;
    state.running.delete(attempt);
  }
});

aroundAll(async (runSuite, {}, suite) => {
  const failures: string[] = [];
  state.failures = failures;
  await runSuite();
  state.failures = undefined;
  if (failures.length > 0) {
    (suite.meta as Record<string, unknown>)[FAILURES_META_KEY] = failures;
  }
});
