import jestCircus from "jest-circus/runner";

import {
  BIND_REMEDY,
  LATE_REMEDY,
  callText,
  emissionEnabled,
  quoted,
} from "./emit";
import { type FileResult, openChannel } from "./jest-channel";

const { default: circus } = jestCircus;

/** The parts of a jest-circus test or describe block that are read. */
interface Block {
  type: "describeBlock" | "test";
  name: string;
  children?: Block[];
}

interface CircusEvent {
  name: string;
  test?: Block;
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

/** The last attempt at a test. */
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

/** Why `declare` cannot attribute a call, or undefined when it can. */
function refusal(
  attempt: Attempt | undefined,
  attempts: Iterable<Attempt>,
): string | undefined {
  if (attempt?.finished) {
    return `was called after its test "${attempt.name}" had finished. ${LATE_REMEDY}`;
  }
  if (attempt) return undefined;
  const running = [...attempts].filter((a) => !a.finished).map((a) => a.name);
  if (running.length === 0) {
    return "was called outside a running test. Call trace() in the test body.";
  }
  return `was called outside the async context of any test while tests were running (${quoted(running)}), so its test cannot be told. ${BIND_REMEDY}`;
}

/**
 * jest `testRunner`: runs `jest-circus/runner`. While `QUIRE_TRACE_EMIT=1` it
 * adds to each test's result the ids the test declared with `trace()`, which is
 * how they reach the reporter.
 */
export default async function runner(
  globalConfig: unknown,
  config: object,
  environment: Environment,
  ...rest: unknown[]
): Promise<FileResult> {
  if (!emissionEnabled()) {
    return circus(globalConfig, config, environment, ...rest);
  }
  const attempts = new Map<object, Attempt>();
  const failures: string[] = [];
  let tests: Block[] = [];

  openChannel(environment.global, {
    declare(identity, ids) {
      const attempt = identity && attempts.get(identity);
      const refused = refusal(attempt, attempts.values());
      if (refused !== undefined) {
        const message = `${callText(ids)} ${refused}`;
        failures.push(message);
        return message;
      }
      for (const id of ids) attempt!.ids.add(id);
      return undefined;
    },
  });

  const own = environment.handleTestEvent;
  environment.handleTestEvent = (event, state) => {
    const { name, test } = event;
    if (name === "test_start" && test) {
      // A retry starts the test again and replaces the attempt before it.
      attempts.set(test, { name: test.name, ids: new Set(), finished: false });
    } else if (/^test_(done|skip|todo)$/.test(name) && test) {
      attempts.get(test)!.finished = true;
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
    ...rest,
  );
  const cases = result.testResults;
  if (
    cases.length !== tests.length ||
    cases.some(({ title }, i) => title !== tests[i].name)
  ) {
    failures.push("the results jest-circus returned do not match its tests");
  }
  cases.forEach((testCase, i) => {
    testCase.quireTraceIds = [...(attempts.get(tests[i])?.ids ?? [])];
  });
  result.quireTraceFailures = failures;
  return result;
}
