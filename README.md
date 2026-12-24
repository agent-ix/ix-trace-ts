# @agent-ix/ix-trace-ts

[![npm](https://img.shields.io/npm/v/@agent-ix/ix-trace-ts)](https://www.npmjs.com/package/@agent-ix/ix-trace-ts)
[![Discord](https://img.shields.io/badge/Discord-Join%20us-5865F2?logo=discord&logoColor=white)](https://discord.gg/k8DVhuYBR2)
[![License](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue)](#license)

@agent-ix/ix-trace-ts binds source code to requirement ids, with two helpers and a reporter each for vitest and jest. `trace()` declares the ids a test verifies, and `implementing()` declares the ids a class, method or function implements.

With `QUIRE_TRACE_EMIT=1`, the reporter writes each test's ids into the JUnit XML file as a `trace` property, so a requirement can be traced to the tests that verify it. `implementing()` checks that each id is id-shaped and returns the marked declaration unchanged.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/agent-ix/ix-trace-ts/main/docs/images/hero-dark.svg">
  <img alt="With QUIRE_TRACE_EMIT=1, trace(&quot;FR-001-AC-1&quot;) in a vitest test stores the id on the test's meta under quireTraceIds. TraceReporter reads it when the run ends and writes it to the JUnit file as a trace property on that test case." src="https://raw.githubusercontent.com/agent-ix/ix-trace-ts/main/docs/images/hero-light.svg">
</picture>

## Getting started

```sh
npm install @agent-ix/ix-trace-ts
```

`vitest` `^4.1.2` and `jest-circus` `^30.5.0` are optional peer dependencies. Install the one for your test runner in any project that uses `trace()` or a reporter. `jest-circus` is jest's own test runner, at the version of `jest`.

## Usage

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/agent-ix/ix-trace-ts/main/docs/images/entries-dark.svg">
  <img alt="The package has an entry for production code and one for each test runner. The root exports implementing and imports no other package, so production code can use it where no test runner is installed. The ./vitest subpath exports trace, TraceReporter and loads vitest ^4.1.2. The ./jest subpath exports trace, with the jest runner and reporter at ./jest/runner and ./jest/reporter, and loads jest-circus ^30.5.0." src="https://raw.githubusercontent.com/agent-ix/ix-trace-ts/main/docs/images/entries-light.svg">
</picture>

### Declaring what a test verifies

Add the reporter to `vitest.config.ts`:

```ts
import { TraceReporter } from "@agent-ix/ix-trace-ts/vitest";
export default {
  test: { reporters: [new TraceReporter({ outputFile: "junit.xml" })] },
};
```

Call `trace()` in a test body:

```ts
import { it } from "vitest";
import { trace } from "@agent-ix/ix-trace-ts/vitest";

it("verifies the thing", () => {
  trace("FR-001-AC-1");
});
```

Run `QUIRE_TRACE_EMIT=1 npx vitest run`. `junit.xml` then holds:

```xml
<testcase classname="verifies the thing" file="parser.test.ts" name="verifies the thing" time="0.0017">
    <property name="trace" value="FR-001-AC-1"/>
</testcase>
```

Without `QUIRE_TRACE_EMIT=1`, `trace()` returns immediately and the reporter writes vitest's plain JUnit output.

#### jest

Set the runner and the reporter in `jest.config.js`:

```js
module.exports = {
  testRunner: "@agent-ix/ix-trace-ts/jest/runner",
  reporters: [
    "default",
    ["@agent-ix/ix-trace-ts/jest/reporter", { outputFile: "junit.xml" }],
  ],
};
```

Import `trace` from `@agent-ix/ix-trace-ts/jest`, call it in a test body and run `QUIRE_TRACE_EMIT=1 npx jest`. The file has the same form. The run fails when only one of the two is configured, or when `jest-circus` is older than 30.5.0. Without `QUIRE_TRACE_EMIT=1` the tests run on jest's own runner and no file is written.

#### Concurrent tests

`trace()` declares its ids for the test whose asynchronous context makes the call, so concurrent tests each keep their own ids. When no test can be found for a call, `trace()` throws and the reporter fails the run and writes no file, even if the error is caught. This happens for:

- a call outside any test, such as one in `beforeAll`: call `trace()` in the test body
- a call after its test finished: await the work that makes the call
- a call from a callback that does not run in a test's context: bind it in the test with `AsyncResource.bind()` from `node:async_hooks`

A call that a test leaves behind is seen only while its worker process still runs.

A listener that one test registers and another test fires runs for the test that fires it. `AsyncResource.bind()` keeps it with the first.

A retried test keeps the ids of its last attempt only. The ids of earlier attempts are dropped.

An emitting run deletes the JUnit file of an earlier run when it starts, so a run that is refused or stops early leaves no file.

### Tracing a repository end to end

A repository whose tests are bound to its specification has these parts:

1. Requirements in `spec/`, each with a table of acceptance criteria.
2. This package and a test runner: `npm install --save-dev @agent-ix/ix-trace-ts vitest`, or `npm install --save-dev @agent-ix/ix-trace-ts jest jest-circus`.
3. The reporter in the runner's configuration, writing `junit.xml` at the root of the repository, as shown above.
4. A test for each criterion verified by `Test`, naming it with `trace("FR-001-AC-1")`. `quire matrix` lists the criteria and shows which are `tagged`.
5. The suite, listed in `spec/evidence/suites.md` with an id such as `SUITE-001`.
6. A job that runs the tests and then records the run, also when tests failed:

```sh
rm -f junit.xml; status=0
QUIRE_TRACE_EMIT=1 npx vitest run || status=$?
quoin evidence record --suite SUITE-001 --tool "vitest 4.1.12" --adapter junit --results junit.xml || exit 1
exit $status
```

For jest, run `QUIRE_TRACE_EMIT=1 npx jest` and give `--tool "jest 30.5.2"`. The version is the exact version of the runner that ran.

A failed run is recorded too, and binds nothing to a failed test. The job still ends as failed. In GitHub Actions, where the two are separate steps, give the record step `if: ${{ !cancelled() }}`. In this repository `make test-evidence` is the job.

Name in `trace()` the acceptance criteria and constraints a test asserts. It may also name a test case or validation criterion that `spec/` declares. That backs its row in `quire coverage`, and binds a criterion only when the criterion's Verification cell names the test case. An id that `spec/` does not declare makes `quoin evidence record` exit 1.

Without `QUIRE_TRACE_EMIT=1` nothing is bound and the record step fails.

### Declaring what production code implements

```ts
import * as ixTrace from "@agent-ix/ix-trace-ts";

@ixTrace.implementing("FR-007-AC-1")
export class Parser {
  @ixTrace.implementing("FR-007-AC-2")
  parse() {}
}

export const load = ixTrace.implementing("FR-007-AC-3")(() => 1);
```

A class, method, getter or setter takes `implementing()` as a decorator, under standard decorators or `experimentalDecorators`. A function is written as a `const` arrow or function expression wrapped by `implementing(...)(fn)`, which returns the function unchanged. Write ids as double-quoted literals so they bind statically.

When vitest runs a file that uses decorators, set `"experimentalDecorators": true` in `tsconfig.json`.

## Reference

### `@agent-ix/ix-trace-ts`

| Export                         | Description                                                                                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `implementing(first, ...rest)` | Declares the ids the marked class, method, getter, setter or function implements. Returns a function that works as a decorator and as a wrapper. Throws `TypeError` when no id is given or an id is not id-shaped. |

An id is id-shaped when it is a kind followed by hyphen-separated alphanumeric segments, at least one containing a digit, for example `FR-007-AC-1`.

### `@agent-ix/ix-trace-ts/vitest`

| Export          | Description                                                                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trace(...ids)` | Declares the ids the running test verifies. Does nothing unless `QUIRE_TRACE_EMIT=1`. Throws when no test can be found for the call.                                 |
| `TraceReporter` | vitest reporter, also the default export. Without `QUIRE_TRACE_EMIT=1` it is vitest's own JUnit reporter. With it, it writes the JUnit file with `trace` properties. |

The `TraceReporter` constructor takes an optional `{ outputFile }`, the path of the JUnit file. It defaults to vitest's `outputFile` config. When neither is set, the XML is printed to the log.

With `QUIRE_TRACE_EMIT=1`, each reporter writes one `<testcase>` per test. `name` and `classname` are the title as written in source (for `it.each`, the template title), `file` is the test file's path relative to vitest's `root` or jest's `rootDir`, and each distinct id appears once in the `trace` property, comma-separated. Node's `node:test` runner is unsupported.

### `@agent-ix/ix-trace-ts/jest`

| Import path                           | Description                                                                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `@agent-ix/ix-trace-ts/jest`          | Exports `trace(...ids)`, the same helper for a jest test.                                                                                   |
| `@agent-ix/ix-trace-ts/jest/runner`   | Value of jest's `testRunner`. Runs `jest-circus/runner` and carries the ids to the reporter.                                                |
| `@agent-ix/ix-trace-ts/jest/reporter` | Entry for jest's `reporters`. Takes an optional `{ outputFile }`, relative to `rootDir`. When it is not set, the XML is printed to the log. |

The reporter fails the run when a test file did not run under the package's runner, and the runner fails it when the reporter is not configured.

### Environment

| Variable           | Description                                                                   |
| ------------------ | ----------------------------------------------------------------------------- |
| `QUIRE_TRACE_EMIT` | Enables emission when set to exactly `1`. Any other value leaves it disabled. |

## Building and testing

```sh
pnpm install
make build
make test
make lint
make test-evidence
```

`make test-evidence` runs the tests and records their evidence with `quoin`. `make format` applies prettier.

## Contributing

See the [Agent IX contributing guide and CLA](https://github.com/agent-ix/.github) and [`CONTENT_RIGHTS.md`](CONTENT_RIGHTS.md).

## License

AGPL-3.0-or-later. See [`LICENSE`](LICENSE).
