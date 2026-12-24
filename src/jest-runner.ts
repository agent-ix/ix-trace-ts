import { createHook, executionAsyncResource } from "node:async_hooks";

import circusManifest from "jest-circus/package.json";
import jestCircus from "jest-circus/runner";

import {
  callText,
  emissionEnabled,
  lateCall,
  setupError,
  strayCall,
} from "./emit";
import {
  type FileResult,
  REPORTER_ENV,
  REPORTER_REMEDY,
  openChannel,
} from "./jest-channel";
import { relativePath } from "./junit";

const circus =
  typeof jestCircus === "function" ? jestCircus : jestCircus.default;

/** The parts of a jest-circus test or describe block that are read. */
interface Block {
  type: "describeBlock" | "test";
  name: string;
  children?: Block[];
}

/** The part of jest's `expect` that tells the running test. */
interface Expect {
  getState(): { currentTestIdentity?: () => Block | undefined };
}

interface CircusEvent {
  name: string;
  test?: Block;
  /** On `setup`: the globals of the test file. */
  runtimeGlobals?: { expect: Expect };
}

type EventHandler = (
  event: CircusEvent,
  state: { rootDescribeBlock: Block },
) => unknown;

/** The parts of a jest test environment that are used. */
interface Environment {
  global: object;
  handleTestEvent?: EventHandler;
}

/** One attempt at a test: a retried test has several. */
interface Attempt {
  name: string;
  ids: Set<string>;
  finished: boolean;
}

/** The tests under `block`, in the order jest-circus reports their results. */
function testsOf(block: Block): Block[] {
  return (block.children ?? []).flatMap((child) =>
    child.type === "test" ? [child] : testsOf(child),
  );
}

/** Why this run cannot emit, or undefined when it can. */
function setupProblem(): string | undefined {
  const { version } = circusManifest;
  const [major, minor] = version.split(".").map(Number);
  if (major < 30 || (major === 30 && minor < 5)) {
    return `jest-circus ${version} is installed, and 30.5.0 or later is required while QUIRE_TRACE_EMIT=1.`;
  }
  if (process.env[REPORTER_ENV] !== "1") {
    return `the ids of trace() would be lost, since no reporter writes them. ${REPORTER_REMEDY}`;
  }
  return undefined;
}

/**
 * Tells which attempt at a test a call belongs to. jest gives all attempts at a
 * test one identity, so a call left behind by an attempt that failed looks like
 * one of the attempt that replaced it. This follows each async operation back to
 * the attempt that was running when its first ancestor was started.
 */
class Attempts {
  readonly all: Attempt[] = [];
  private readonly last = new WeakMap<Block, Attempt>();
  private readonly origin = new WeakMap<object, Attempt>();
  private readonly hook = createHook({
    init: (_id, _type, _trigger, resource) => {
      const attempt =
        this.origin.get(executionAsyncResource()) ?? this.running();
      if (attempt) this.origin.set(resource, attempt);
    },
  }).enable();

  expect: Expect | undefined;

  start(test: Block): void {
    const attempt = {
      name: test.name,
      ids: new Set<string>(),
      finished: false,
    };
    this.all.push(attempt);
    this.last.set(test, attempt);
  }

  lastOf(test: Block): Attempt | undefined {
    return this.last.get(test);
  }

  /** The attempt the caller belongs to. */
  calling(): Attempt | undefined {
    const latest = this.latest();
    return latest && (this.origin.get(executionAsyncResource()) ?? latest);
  }

  /** Stop following; an attempt of a file that has ended is known to be over. */
  stop(): void {
    this.hook.disable();
  }

  /** As `latest`, but nothing between two attempts, where jest's own code runs. */
  private running(): Attempt | undefined {
    const attempt = this.latest();
    return attempt?.finished ? undefined : attempt;
  }

  /** The last attempt at the test whose async context the caller is in. */
  private latest(): Attempt | undefined {
    const test = this.expect?.getState().currentTestIdentity?.();
    return test && this.last.get(test);
  }
}

/** Calls refused after their file's result was returned, for the next file's. */
const late: string[] = [];

/**
 * jest `testRunner`: runs `jest-circus/runner`. While `QUIRE_TRACE_EMIT=1` it
 * adds to each test's result the ids the test declared with `trace()`, which is
 * how they reach the reporter.
 */
export default async function runner(
  globalConfig: unknown,
  config: { rootDir: string },
  environment: Environment,
  runtime: unknown,
  testPath: string,
  ...rest: unknown[]
): Promise<FileResult> {
  if (!emissionEnabled()) {
    return circus(
      globalConfig,
      config,
      environment,
      runtime,
      testPath,
      ...rest,
    );
  }
  const problem = setupProblem();
  if (problem !== undefined) throw setupError(problem);

  const file = relativePath(config.rootDir, testPath);
  const attempts = new Attempts();
  const failures: string[] = [];
  let returned = false;
  let tests: Block[] = [];

  openChannel(environment.global, {
    declare(ids) {
      const attempt = attempts.calling();
      if (attempt && !attempt.finished) {
        for (const id of ids) attempt.ids.add(id);
        return undefined;
      }
      const running = attempts.all.filter((a) => !a.finished);
      const why = attempt
        ? lateCall(attempt.name, file)
        : strayCall(running.map(({ name }) => name));
      const message = `${callText(ids)} ${why}`;
      failures.push(message);
      if (returned) late.push(message);
      return message;
    },
  });

  const own = environment.handleTestEvent;
  environment.handleTestEvent = (event, state) => {
    const { name, test } = event;
    if (name === "setup") {
      attempts.expect = event.runtimeGlobals?.expect;
    } else if (name === "test_start" && test) {
      // A retry starts the test again and replaces the attempt before it.
      attempts.start(test);
    } else if (/^test_(done|skip|todo)$/.test(name) && test) {
      attempts.lastOf(test)!.finished = true;
    } else if (name === "run_finish") {
      tests = testsOf(state.rootDescribeBlock);
    }
    return own?.call(environment, event, state);
  };

  const result = await circus(
    globalConfig,
    // The reporter reads each title from source at the test's location.
    { ...config, testLocationInResults: true },
    environment,
    runtime,
    testPath,
    ...rest,
  ).finally(() => attempts.stop());
  const cases = result.testResults;
  if (
    cases.length !== tests.length ||
    cases.some(({ title }, i) => title !== tests[i].name)
  ) {
    failures.push("the results jest-circus returned do not match its tests");
  }
  cases.forEach((testCase, i) => {
    testCase.quireTraceIds = [...(attempts.lastOf(tests[i])?.ids ?? [])];
  });
  failures.push(...late.splice(0));
  returned = true;
  result.quireTraceFailures = failures;
  return result;
}
