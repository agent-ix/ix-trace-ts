---
id: FR-001
title: "vitest trace() helper and reporter emit the trace mark into JUnit output"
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

# FR-001: vitest trace() helper and reporter emit the trace mark into JUnit output

## Description

The TypeScript package SHALL provide a typed `trace(...ids)` helper.

While emission is enabled, the package's vitest reporter SHALL write the ids a test
declared into the JUnit XML as the mark of [Quoin FR-120](ix://agent-ix/quoin/FR-120),
under its Emitter contract (E-1..E-10). This requirement is the vitest binding of
that contract. [FR-003](./FR-003-jest-trace-helper-runner-and-reporter.md) is the jest
binding, and `node:test` is recorded as unsupported (see Limits).

The static side is unchanged: quire-rs [FR-051](ix://agent-ix/quire-rs/FR-051) binds
`trace("FR-001-AC-1")` from the syntax tree with no code executed.

### Package entry

The vitest `trace` and `TraceReporter` are imported from the subpath
`@agent-ix/ix-trace-ts/vitest`, which the package declares in its `exports` map. The
package root exports `implementing` only ([FR-002](./FR-002-implementing-construct.md)),
so that production code importing the root loads no test runner. The package is
pre-release, so the move from the root carries no compatibility export.

### The helper

`trace(...ids: string[]): void` is a real exported, type-checked function, so the
canonical form is not an undefined symbol. It declares its ids for the test the call
belongs to by writing them to that test's `meta`, which vitest carries to the
reporter; it does nothing else. While emission is not enabled it returns
immediately, records nothing and touches no runner state. No file is involved.

### Attribution

A call belongs to the test whose asynchronous execution context makes it, however
many tests are running. While emission is enabled the reporter adds a vitest setup
file to each project. That file runs every attempt at a test in an asynchronous
context of its own, through vitest's public `aroundEach` hook, so a call made after
an `await`, in a timer or in a hook of the test still finds its test.

- While emission is enabled, `trace()` SHALL declare its ids for the test whose
  context makes the call, in a sequential test, an `it.concurrent` test and a test
  that inherits concurrency from `describe.concurrent` alike.
- When vitest retries a test, the test SHALL carry only the ids its last attempt
  declared, since the outcome recorded is that attempt's. Repeated runs of a test
  accumulate.
- If a call is made outside every such context, then `trace()` SHALL throw an error
  naming the ids, the tests that were running and the remedy, however many tests were
  running.
- If the test or the attempt whose context makes the call has finished, then `trace()`
  SHALL throw an error naming the ids, that test, its file and the remedy. This holds
  in a worker that runs several files (`isolate: false`) as well.
- If `trace()` refused a call, then the reporter SHALL fail the run with that message
  and write no result file. It does so whether or not the error was caught, and also
  for a call made while a file loads, in a file whose tests are all skipped, or after
  the last test of its file.

### The reporter

The reporter is additive over vitest's standard JUnit output. While emission is
not enabled it writes the plain JUnit result a project would get without the
reporter, with no `trace` property and vitest's default naming, and never
nothing; the variable changes what is added, not whether a result file exists.

While emission is enabled the reporter writes the JUnit file itself, one
`<testcase>` per test, with the runner's own outcome, and adds
`<property name="trace" value="…"/>` to each test that declared ids, holding each
distinct id once. The order of ids carries no meaning.

Emission is enabled by the environment variable `QUIRE_TRACE_EMIT=1` and by nothing
else. `QUIRE_TRACE_EMIT` is the enable name for the pytest and TypeScript emitters
only. The Rust emitter is enabled by a cargo feature, not by this variable.

When an emitting run starts, the reporter SHALL delete the result file an earlier run
left at its configured output path, and no other file. A run that is refused, crashes
or is killed therefore leaves no result file, so its record step cannot read the
outcome of an earlier run.

### The symbol

For each case the reporter writes as `name` and again as `classname` the
`qualified_name` that `quire coverage --json` reports for the test, and as `file`
the repo-relative `/`-separated path. vitest and jest register tests only through
`it`/`test`, so there is no class-qualified form: the symbol is the title.

| Registration shape                                        | `name` and `classname`                                                                                                            |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `it`/`test`                                               | The registered title exactly as written in source. An enclosing `describe` does not qualify it.                                   |
| `it.each`/`test.each`                                     | The template title as written in source (for example `adds %s`), never the interpolated title; each case is its own `<testcase>`. |
| Modifier shapes (`it.skipIf(c)(…)`, `it.only`, `it.skip`) | The registered title, once, whatever the modifier.                                                                                |

vitest registers each `each` case under its interpolated title and keeps no template.
The reporter therefore enables vitest's task location, reads the registration's
literal template from the source text at that location, and uses it as the symbol.
If the template cannot be recovered (for example it is held in a variable or built
from an expression), the enabled run fails with an error naming the test; it never
falls back to the interpolated title.

### Limits

These are known shortfalls, stated so that no conformance is claimed that the
package cannot meet.

- **Amended E-4 exception.** A test whose ids are supplied by a `trace(...)` call
  inside its body, and which never reaches that call (skipped by a modifier, or
  throwing before the call), is recorded with the runner's outcome and no `trace`
  property. This is the exception to E-4 and to FR-120-AC-5 as amended in
  [Quoin FR-120](ix://agent-ix/quoin/FR-120), and this package conforms to it. Such
  an entry has no ids known at record time and discharges nothing. A test that calls
  `trace` before it throws or skips is recorded with its ids. Declaring ids at
  registration is outside this requirement.
- **`--configLoader runner` is unsupported while emission is off.** The reporter
  loads vitest's JUnit reporter lazily so that test workers importing `trace`
  never load `vitest/node`. Under `--configLoader runner`, with the package
  loaded from outside `node_modules`, that late import fails ("Vite module runner
  has been closed") and no result file is written. The default config loader is
  supported.
- **E-7 is verified only by an opt-in run.** The cost check (FR-001-AC-10) times
  wall-clock, which varies with host load, so it runs only with
  `QUIRE_PERF_TESTS=1` on an uncontended host and is skipped otherwise.
- **`node:test` is unsupported.** Node's built-in runner (`node --test`) has no reporter
  from this package, so its JUnit report carries no `trace` property and
  `quoin evidence record --adapter junit` binds no criteria from it. The runners
  this package supports are vitest and jest. A repository that tests on `node:test` binds
  criteria statically (quire-rs FR-051) and records evidence by a reporter of its own that meets the FR-120 Emitter contract. The requirement is revisited by amendment when a
  `node:test` reporter is specified.
- **A callback runs for the test that triggers it.** A listener one test registers on
  a shared object and another test fires runs in the context of the test that fired
  it, and its `trace()` call belongs to that test. Binding the callback with
  `AsyncResource.bind()` from `node:async_hooks` keeps it with the test that
  registered it.
- **vitest browser mode has no asynchronous context.** A browser has no
  `node:async_hooks`, so the setup file is not added to a browser project. There a call
  belongs to the test vitest reports as running, and `trace()` in a concurrent test
  throws.
- **A call the worker process does not live to make is not seen.** When a test leaves
  work behind and vitest stops the worker before that work calls `trace()`, no call
  happens and nothing is reported.
- **A project can discard the report of a late call.** A refused call made after the
  last test of its file reaches the reporter as an unhandled error. A project that sets
  vitest's `onUnhandledError` to drop every error, or registers an
  `unhandledRejection` listener of its own, drops that report.

## Rationale

The JUnit reader exists and nothing writes the mark. A runtime reporter is the one
place that sees a test however it was declared. The runner's default JUnit naming
joins `describe` titles into a name the extractor does not use, so the reporter
renames every case.

## Acceptance Criteria

| ID           | Criteria                                                                                                                                                                                                                                                                                                                                       | Verification |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| FR-001-AC-1  | `trace("FR-001-AC-1", "TC-041")` type-checks as an exported function accepting string ids, and a call with a non-string argument is a compile-time error.                                                                                                                                                                                      | Test         |
| FR-001-AC-2  | While `QUIRE_TRACE_EMIT` is unset or not `1`, the helper records nothing, the reporter writes no `trace` property, the suite's runner results equal those of a run without the package, and the package has no runtime dependency beyond the runner.                                                                                           | Test         |
| FR-001-AC-3  | While enabled, a test that calls `trace` with several ids, or calls it more than once, carries each distinct id once in its `trace` property; a test that did not call it carries none.                                                                                                                                                        | Test         |
| FR-001-AC-4  | While enabled, every id written was an argument of a `trace` call in that test; an id is never inferred from a title or file name.                                                                                                                                                                                                             | Test         |
| FR-001-AC-5  | While enabled, an `it` inside two nested `describe` blocks reports its bare title, and an `it.each` with two cases yields two `<testcase>` elements both named by the template title; for each, `name` equals `classname`, `file` is the repo-relative path, and all three equal what `quire coverage --json` reports for the same fixture.    | Test         |
| FR-001-AC-6  | While enabled, `it.skipIf(true)(…)`, `it.only` and `it.skip` registrations each report their registered title once with the runner's outcome (`skip` for a skipped one), and a test skipped by its modifier carries no ids and discharges nothing.                                                                                             | Test         |
| FR-001-AC-7  | A test that calls `trace` and then throws or fails an assertion is recorded `fail` with its ids; the outcome written is always the runner's.                                                                                                                                                                                                   | Test         |
| FR-001-AC-8  | Under vitest's default parallel execution across files, and with `it.concurrent`, `it.concurrent.each` and nested `describe.concurrent` tests interleaved in one file, each tagged test appears once with exactly its own ids, whether declared before or after an `await`, in a hook, or in a test that then fails.                           | Test         |
| FR-001-AC-9  | The result file is written by the reporter during the run; no sidecar file is merged and no step after vitest exits rewrites names or ids.                                                                                                                                                                                                     | Test         |
| FR-001-AC-10 | While enabled, a 500-test tagged suite adds under 5% to the median wall-clock time of the same suite with emission disabled, over at least five runs.                                                                                                                                                                                          | Test         |
| FR-001-AC-11 | A real vitest suite run with emission enabled produces a result file that `quoin evidence record` accepts and whose obligation is bound; the same suite with its tagged test made to fail yields a failing entry and binds nothing.                                                                                                            | Test         |
| FR-001-AC-12 | While enabled, an `it.each` whose template cannot be recovered from the source at the registration's location (held in a variable or built from an expression) fails the run with an error naming the test, and the reporter writes no interpolated title as the symbol.                                                                       | Test         |
| FR-001-AC-13 | While `QUIRE_TRACE_EMIT` is unset or not `1`, a project configured with the reporter still gets a JUnit result file equal to the plain JUnit result without the reporter, with no `trace` property; the reporter never writes nothing.                                                                                                         | Test         |
| FR-001-AC-14 | `@agent-ix/ix-trace-ts/vitest` exports `trace` and `TraceReporter`, the README and the documented imports use that path, and the package root does not export them.                                                                                                                                                                            | Test         |
| FR-001-AC-15 | A test that vitest retries carries the ids declared by its last attempt and none declared only by an earlier one, in a sequential and in a concurrent test; a repeated test carries the ids of all its repeats.                                                                                                                                | Test         |
| FR-001-AC-16 | While enabled, a `trace()` call outside any test, one from a callback without a test's context while a sequential or a concurrent test runs, and one made after its test finished each fail the run with a message naming the ids, the test or the running tests and the remedy, also when the error is caught, and no result file is written. | Test         |
| FR-001-AC-17 | While enabled, a refused call fails the run and leaves no result file also when it is made after the last test of its file, while a file whose tests are all skipped loads, or, with `isolate: false`, while a later file's test runs; that later test does not carry the id.                                                                  | Test         |
| FR-001-AC-18 | While enabled, a run that is refused or killed leaves no file at the configured output path, where an earlier run had written one.                                                                                                                                                                                                             | Test         |

## Constraints

| ID           | Constraint                                                                                                  | Type   | Validation |
| ------------ | ----------------------------------------------------------------------------------------------------------- | ------ | ---------- |
| FR-001-CON-1 | The package SHALL NOT merge, patch or rewrite a result file after vitest has written it (Quoin FR-120 E-8). | Design | Inspection |

## Dependencies

- **Upstream**: [Quoin FR-120](ix://agent-ix/quoin/FR-120) (the mark and the Emitter contract, including the amended E-4 exception); [quire-rs FR-051](ix://agent-ix/quire-rs/FR-051) (the marker form, and the `qualified_name` the reporter must equal, pinned by FR-051-AC-47; the end-to-end demonstration of the emitter chain is FR-051-AC-48). FR-051-AC-47 and FR-051-AC-48 are added by quire-rs#622, which lands together with this specification.
- **Upstream**: [US-001](../usecase/US-001-run-a-tagged-suite-and-record-its-evidence.md), which traces to [StR-001](../stakeholder/StR-001-typescript-tests-bind-ids-at-run-time.md).
- **Sibling**: [FR-003](./FR-003-jest-trace-helper-runner-and-reporter.md), the jest binding, and `ix-trace-py` FR-001, the pytest binding of the same contract.
