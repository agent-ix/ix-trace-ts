// The vitest setup file TraceReporter adds to each project while emission is
// enabled. It runs each attempt at a test in an async context of its own, which
// is how trace() finds its test when several run at once.
import { AsyncLocalStorage } from "node:async_hooks";

import { type RunnerTestCase, aroundAll, aroundEach } from "vitest";

import {
  type Attempt,
  FAILURES_META_KEY,
  attribution,
  installAttribution,
} from "./attribution";
import { declaredIds, setDeclaredIds } from "./trace";

const context = new AsyncLocalStorage<Attempt>();
const failures: string[] = [];
const running = attribution()?.running ?? new Set<Attempt>();
installAttribution({ current: () => context.getStore(), running, failures });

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
  running.add(attempt);
  try {
    await context.run(attempt, runTest);
  } finally {
    attempt.finished = true;
    running.delete(attempt);
  }
});

aroundAll(async (runSuite, {}, suite) => {
  await runSuite();
  if (failures.length > 0) {
    (suite.meta as Record<string, unknown>)[FAILURES_META_KEY] = failures;
  }
});
