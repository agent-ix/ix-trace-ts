---
id: FR-003
title: "jest trace() helper, runner and reporter emit the trace mark into JUnit output"
type: FR
relationships:
  - target: "ix://agent-ix/ix-trace-ts/StR-001"
    type: "implements"
    cardinality: "1:1"
  - target: "ix://agent-ix/ix-trace-ts/US-001"
    type: "implements"
    cardinality: "1:1"
  - target: "ix://agent-ix/quoin/FR-120"
    type: "implements"
    cardinality: "1:1"
  - target: "ix://agent-ix/quire-rs/FR-051"
    type: "consumes"
    cardinality: "1:1"
---

# FR-003: jest trace() helper, runner and reporter emit the trace mark into JUnit output

## Description

While emission is enabled, the package's jest reporter SHALL write the ids a jest
test declared into the JUnit XML as the mark of
[Quoin FR-120](ix://agent-ix/quoin/FR-120), under its Emitter contract. This is the
jest binding of that contract. The enable switch, the shape of the JUnit file, the
symbol table and the rule for an `each` template are those of
[FR-001](./FR-001-vitest-trace-helper-and-reporter.md) and are not restated here.

### Entries

| Import path                           | Provides                                                               |
| ------------------------------------- | ---------------------------------------------------------------------- |
| `@agent-ix/ix-trace-ts/jest`          | `trace(...ids: string[]): void`, called in a test body.                |
| `@agent-ix/ix-trace-ts/jest/runner`   | The value of jest's `testRunner` option. It runs `jest-circus/runner`. |
| `@agent-ix/ix-trace-ts/jest/reporter` | An entry of jest's `reporters` option, taking `{ outputFile }`.        |

The three are CommonJS modules, since jest loads a test's imports as CommonJS by
default. They load no vitest module. `jest-circus` `^30.5.0` is an optional peer
dependency: 30.5.0 is the first release whose `expect.getState()` carries
`currentTestIdentity`. An earlier release runs tests as before while emission is not
enabled, and is refused while it is.

### The channel

Ids travel from a test to the reporter through jest's public API only:

1. `trace()` hands its ids to the runner through a channel the runner puts on the test
   environment's global. The runner reads the identity of the calling test from
   `expect.getState().currentTestIdentity()`, which jest keeps per asynchronous
   context, so concurrent tests are told apart. jest gives every attempt at a test
   the same identity, so the runner also follows, through Node's `async_hooks`, which
   attempt each asynchronous operation descends from.
2. The runner observes test events through the test environment's
   `handleTestEvent` hook, calling the environment's own handler after it, and
   collects the ids each test declared.
3. The runner returns the result of `jest-circus/runner` with the ids added to each
   test's entry. jest carries that object from the worker process to its reporters.

The runner asks jest for test locations, which the reporter needs to read a title
from source.

## Behavior

- While emission is not enabled, the runner SHALL return the result of
  `jest-circus/runner` unchanged.
- While emission is not enabled, `trace()` SHALL record nothing.
- While emission is not enabled, the reporter SHALL write no file. jest writes no
  JUnit file of its own, so there is no plain result to keep.
- While emission is enabled, the reporter SHALL write one `<testcase>` per test with
  jest's own outcome. A test jest reports as pending or todo is `skip`.
- When jest retries a test, the runner SHALL keep only the ids its last attempt
  declared.
- If the attempt that makes a call has finished, then `trace()` SHALL refuse the call,
  also while a later attempt at the same test is running.
- If a call's test cannot be told, then `trace()` SHALL throw an error naming the ids,
  the test or the candidate tests, and the remedy. The cases are a call outside a
  running test, a call after its test finished, and a call from a callback that lost
  its test's asynchronous context.
- If a call's test could not be told, then the reporter SHALL fail the run with that
  message and write no result file, whether or not the test caught the error. A call
  made after its file finished is reported with the next file its worker runs.
- When an emitting run starts, the reporter SHALL delete the result file an earlier run
  left at its configured output path, and no other file.
- If emission is enabled and a test file did not run under this package's runner, then
  the reporter SHALL fail the run with a message naming the `testRunner` setting.
- If emission is enabled and the package's runner is absent, then `trace()` SHALL
  throw an error with the same remedy.
- If emission is enabled and `jest-circus` is older than 30.5.0, then the runner SHALL
  fail the run with one message naming the version found and the version required.
- If emission is enabled and the package's reporter is absent, then the runner SHALL
  fail each test file with a message naming the `reporters` setting. The reporter tells
  the runner of its presence through the environment variable
  `QUIRE_TRACE_JEST_REPORTER`, which worker processes inherit.

### Limits

- **Only `jest-circus` is supported.** A project whose `testRunner` is another runner,
  such as `jest-jasmine2`, has no emission channel.
- **The callback limit of FR-001 applies.** A listener that another test fires runs in
  that test's context.
- **A call made after its worker's last file finished is not seen.** jest has taken the
  worker's last result by then.

## Rationale

jest's `AssertionResult` has no field for user metadata, so a reporter alone cannot
learn the ids. The `testRunner` option is public and takes a function that returns the
result object, which makes the result itself the carrier. A file written by the worker
and read by the reporter would be a sidecar, which FR-120 rule E-8 rejects.

## Acceptance Criteria

| ID           | Criteria                                                                                                                                                                                                                                                                                                                                                                  | Verification |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| FR-003-AC-1  | `@agent-ix/ix-trace-ts/jest` exports a `trace` that accepts string ids and rejects a non-string at compile time, `jest/runner` and `jest/reporter` load by their package paths from a jest configuration, no `vitest` specifier is reachable from the three, and `jest-circus` is an optional peer dependency and no runtime dependency.                                  | Test         |
| FR-003-AC-2  | While `QUIRE_TRACE_EMIT` is unset or not `1`, a suite configured with the runner and the reporter gives the same titles, outcomes and exit status as under jest's default runner, and no result file is written.                                                                                                                                                          | Test         |
| FR-003-AC-3  | While enabled, in several worker processes and in band, each test appears once with each distinct id it declared once, a test that called no `trace` carries none, and no id is inferred from a title or file name.                                                                                                                                                       | Test         |
| FR-003-AC-4  | While enabled, nested, `each` (array and tagged table), `skip`, `todo`, `only` and `failing` registrations report the title as written in source as `name` and `classname`, the root-relative path as `file` and jest's outcome, for JavaScript and for TypeScript transformed with source maps, and these equal what `quire coverage --json` reports for the same files. | Test         |
| FR-003-AC-5  | A test that calls `trace` and then fails is recorded `fail` with its ids, and a retried test carries the last attempt's outcome and ids and none declared only by an earlier attempt. A call by an attempt that failed or timed out, made while the next attempt runs, fails the run and is not recorded on that attempt.                                                 | Test         |
| FR-003-AC-6  | While enabled, interleaved `test.concurrent` and `test.concurrent.each` tests, including two with the same title, each carry exactly their own ids, whether declared before or after an `await`.                                                                                                                                                                          | Test         |
| FR-003-AC-7  | While enabled, a `trace()` call outside any test, one made after its test finished, one made after its file finished while its worker runs another file, and one from a callback without a test's context each fail the run with a message naming the ids, the test or candidate tests and the remedy, also when the error is caught, and no result file is written.      | Test         |
| FR-003-AC-8  | While enabled with the reporter but without the runner, the run fails with a message naming the `testRunner` setting, whether or not a test calls `trace()`, and no result file is written.                                                                                                                                                                               | Test         |
| FR-003-AC-9  | While enabled, an `each` whose template cannot be recovered fails the run with an error naming the test, and no result file is written.                                                                                                                                                                                                                                   | Test         |
| FR-003-AC-10 | A jest suite run with emission enabled produces a result file that `quoin evidence record` accepts and whose obligation is bound; with its tagged test made to fail it binds nothing.                                                                                                                                                                                     | Test         |
| FR-003-AC-11 | A jest test file that calls `trace("<id>")` in a test body binds statically, `quire matrix` reporting its criterion as `tagged`, with the import from `@agent-ix/ix-trace-ts/jest` and without it, and with emission neither enabled nor configured.                                                                                                                      | Test         |
| FR-003-AC-12 | While enabled, a run that is refused or killed leaves no file at the configured output path, where an earlier run had written one.                                                                                                                                                                                                                                        | Test         |
| FR-003-AC-13 | With a `jest-circus` older than 30.5.0, a suite configured with the runner and the reporter passes while emission is not enabled; while it is enabled the run fails with one message naming the version found and `30.5.0`, and no result file is written.                                                                                                                | Test         |
| FR-003-AC-14 | While enabled with the runner but without the reporter, in band and in worker processes, the run fails with a message naming the `reporters` setting.                                                                                                                                                                                                                     | Test         |

## Constraints

| ID           | Constraint                                                                                                                                                | Type   | Validation |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- |
| FR-003-CON-1 | The jest entries SHALL use only configuration options, module entries, hooks and typed fields that jest publishes; no jest module is replaced or patched. | Design | Inspection |
| FR-003-CON-2 | The ids SHALL NOT travel from the test to the reporter through a file.                                                                                    | Design | Inspection |

## Dependencies

- **Upstream**: [Quoin FR-120](ix://agent-ix/quoin/FR-120) (the mark and the Emitter contract); [quire-rs FR-051](ix://agent-ix/quire-rs/FR-051) (the marker form and the `qualified_name`).
- **Upstream**: [US-001](../usecase/US-001-run-a-tagged-suite-and-record-its-evidence.md), which traces to [StR-001](../stakeholder/StR-001-typescript-tests-bind-ids-at-run-time.md).
- **Sibling**: [FR-001](./FR-001-vitest-trace-helper-and-reporter.md), the vitest binding.
