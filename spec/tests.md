---
id: TM-001
title: "ix-trace-ts Test Matrix"
type: TestMatrix
---

# Test Matrix

## Overview

This matrix maps every acceptance criterion in `ix-trace-ts/spec/` to the test
that verifies it. Test cases use the `TC-XXX` prefix, and the `Type` column says
what kind of evidence each row is. The package marks its own tests with its own
helper wherever it can.

## Matrix Rules

1. **Coverage Rule** — every acceptance criterion has at least one trace, or an
   explicit row saying why it has none.
2. **A test carries what it asserts** — a `trace()` call names the acceptance criteria
   and constraints its test asserts, and no other id.
3. **Real runs** — emission is observed by running vitest or jest in a subprocess over a
   fixture suite and reading the JUnit file the reporter wrote, not by calling
   reporter internals.

## Functional Requirement Coverage

| Functional Req                            | Acceptance Criteria | Test Cases                                     | Status     |
| ----------------------------------------- | ------------------- | ---------------------------------------------- | ---------- |
| FR-001 vitest trace helper and reporter   | AC-1..18; CON-1     | TC-001..TC-013, TC-029..TC-033, TC-049..TC-051 | ✅ Passing |
| FR-002 implementing decorator and wrapper | AC-1..16; CON-1..5  | TC-014..TC-029                                 | ✅ Passing |
| FR-003 jest helper, runner and reporter   | AC-1..14; CON-1..2  | TC-034..TC-044, TC-052..TC-056                 | ✅ Passing |
| FR-004 traced TypeScript repository       | AC-1..7             | TC-045..TC-048, TC-057..TC-059                 | ✅ Passing |

## Test Case Summary

A `trace()` call in this repository names no test case id
([FR-004](./functional/FR-004-traced-typescript-repository.md)), so `quire coverage`
reports every row of this table as unbacked. The test of row `TC-NNN` has a title that
begins with that id.

| Test ID | Title                                                                                                                                                                                                                                                                                                                  | Type        | Priority | Traces To                  | Status     |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------- | -------------------------- | ---------- |
| TC-001  | `trace` helper type-checks string ids and rejects a non-string at compile time                                                                                                                                                                                                                                         | Integration | P1       | FR-001-AC-1                | ✅ Passing |
| TC-002  | Emission off: helper is a no-op, no `trace` property, results equal a no-package run, no extra runtime dependency                                                                                                                                                                                                      | Integration | P1       | FR-001-AC-2                | ✅ Passing |
| TC-003  | Emission on: several ids or repeated calls give each distinct id once; an uncalled test carries none                                                                                                                                                                                                                   | Integration | P1       | FR-001-AC-3                | ✅ Passing |
| TC-004  | Emission on: ids are only `trace` call arguments, none inferred from titles                                                                                                                                                                                                                                            | Integration | P1       | FR-001-AC-4                | ✅ Passing |
| TC-005  | Symbols: nested `describe` gives bare title, `it.each` yields two cases named by the template title; `name`==`classname`, `file` set, equal to `quire coverage --json`                                                                                                                                                 | Integration | P1       | FR-001-AC-5                | ✅ Passing |
| TC-006  | Modifier registrations (`skipIf`, `only`, `skip`) report the registered title once with the runner's outcome; a test skipped by its modifier carries no ids                                                                                                                                                            | Integration | P1       | FR-001-AC-6                | ✅ Passing |
| TC-007  | A test that calls `trace` then throws is `fail` with its ids                                                                                                                                                                                                                                                           | Integration | P1       | FR-001-AC-7                | ✅ Passing |
| TC-008  | Default parallel execution across files: each tagged test once with its own ids                                                                                                                                                                                                                                        | Integration | P1       | FR-001-AC-8                | ✅ Passing |
| TC-009  | Result file written by the reporter during the run, no sidecar or post-run rewrite                                                                                                                                                                                                                                     | Integration | P1       | FR-001-AC-9                | ✅ Passing |
| TC-010  | Cost: 500-test tagged suite under 5% median wall-clock overhead with emission on (opt-in: runs only with `QUIRE_PERF_TESTS=1`)                                                                                                                                                                                         | Integration | P1       | FR-001-AC-10               | ✅ Passing |
| TC-011  | End to end: real vitest suite -> `quoin evidence record` binds; failing variant binds nothing                                                                                                                                                                                                                          | E2E         | P1       | FR-001-AC-11               | ✅ Passing |
| TC-012  | An `it.each` whose template cannot be recovered (variable or expression) fails the enabled run naming the test, with no interpolated-title fallback                                                                                                                                                                    | Integration | P1       | FR-001-AC-12               | ✅ Passing |
| TC-013  | Emission off: a project configured with the reporter still gets the plain JUnit result a project would get without it, no `trace` property, never no file                                                                                                                                                              | Integration | P1       | FR-001-AC-13               | ✅ Passing |
| TC-014  | Type-check: string ids accepted; a non-string argument and an empty call are compile-time errors                                                                                                                                                                                                                       | Unit        | P1       | FR-002-AC-1                | ✅ Passing |
| TC-015  | Standard decorators: class is the identical constructor; class, method, getter and setter descriptors on the prototype equal the unmarked member's on every attribute                                                                                                                                                  | Unit        | P1       | FR-002-AC-2                | ✅ Passing |
| TC-016  | `experimentalDecorators`: class, method and accessor unchanged, prototype descriptors equal on every attribute                                                                                                                                                                                                         | Unit        | P1       | FR-002-AC-3                | ✅ Passing |
| TC-017  | Wrapper returns the identical arrow function and function expression and keeps their types                                                                                                                                                                                                                             | Unit        | P1       | FR-002-AC-4                | ✅ Passing |
| TC-018  | No retained reference, run under `--expose-gc` (dedicated subprocess or worker execArgv), failing when `gc` is not a function, yielding before `gc()` and before `deref()`: every `WeakRef` dereferences to `undefined`; own names and symbols unchanged; module-level array, closure array and `Map` fixtures fail it | Unit        | P1       | FR-002-AC-5                | ✅ Passing |
| TC-019  | Run-time `TypeError`: empty call shows a well-formed call, non-string names its type and position; several and repeated ids accepted                                                                                                                                                                                   | Unit        | P1       | FR-002-AC-6                | ✅ Passing |
| TC-020  | Package root loads with `vitest` unresolvable, `implementing` works, and no `vitest` module is loaded                                                                                                                                                                                                                  | Integration | P1       | FR-002-AC-7                | ✅ Passing |
| TC-021  | On a test registration or `describe` callback it changes neither registration nor recorded `trace` ids under emission                                                                                                                                                                                                  | Integration | P1       | FR-002-AC-8                | ✅ Passing |
| TC-022  | Zero-argument call of the returned function throws `TypeError` showing the call shapes; two arguments return `undefined`; one returns the argument                                                                                                                                                                     | Unit        | P1       | FR-002-AC-9                | ✅ Passing |
| TC-023  | A fixture module with a marked class, method and wrapped arrow const yields one `implements` per id and no `verifies` through `quire coverage --json`, for both spellings; a renamed import and single-quoted, template-literal and concatenated ids run and bind nothing                                              | E2E         | P1       | FR-002-AC-10               | ✅ Passing |
| TC-024  | Shape rule: `""`, `"FR 2"`, `"A-1, A-2"`, `"FR-XXX"` and `"1-A"` throw `TypeError` naming the argument; `ZZ-001`, `MADEUP-042-AC-9` and `interface_004-AC-1` are accepted; no kind list exists in the package                                                                                                          | Unit        | P1       | FR-002-AC-11               | ✅ Passing |
| TC-025  | A nested marked declaration checks its ids on each call of the enclosing function, a module-level one once at load, and both stay unchanged                                                                                                                                                                            | Unit        | P1       | FR-002-AC-12               | ✅ Passing |
| TC-026  | Positions: standard decorators accept class, method, getter and setter and reject a field; `experimentalDecorators` accepts class and member calls and rejects a property call and a parameter call; a class expression type-checks                                                                                    | Unit        | P1       | FR-002-AC-13               | ✅ Passing |
| TC-027  | Package root namespace keys equal `["implementing"]`                                                                                                                                                                                                                                                                   | Unit        | P1       | FR-002-AC-14               | ✅ Passing |
| TC-028  | Module graph from the built root contains no `vitest` specifier and the package declares no runtime dependency                                                                                                                                                                                                         | Integration | P1       | FR-002-AC-15               | ✅ Passing |
| TC-029  | `exports` map declares `.` and `./vitest`; `@agent-ix/ix-trace-ts/vitest` exports `trace` and `TraceReporter` and the root does not                                                                                                                                                                                    | Integration | P1       | FR-002-AC-16, FR-001-AC-14 | ✅ Passing |
| TC-030  | Interleaved `it.concurrent` tests, declaring ids before and after an `await`, each carry exactly their own                                                                                                                                                                                                             | Integration | P1       | FR-001-AC-8                | ✅ Passing |
| TC-031  | `it.concurrent.each`, nested `describe.concurrent`, hooks, timers and a failing concurrent test each carry exactly their own ids                                                                                                                                                                                       | Integration | P1       | FR-001-AC-8                | ✅ Passing |
| TC-032  | A retried test, sequential or concurrent, carries only its last attempt's ids; a repeated test carries the ids of every repeat                                                                                                                                                                                         | Integration | P1       | FR-001-AC-15               | ✅ Passing |
| TC-033  | A call outside any test, after its test finished, or without a test's context while a sequential or concurrent test runs fails the run with ids, tests and remedy, caught or not, and writes no file                                                                                                                   | Integration | P1       | FR-001-AC-16               | ✅ Passing |
| TC-034  | jest entries: type-check, load by package path, reach no `vitest`, optional peer only                                                                                                                                                                                                                                  | Integration | P1       | FR-003-AC-1                | ✅ Passing |
| TC-035  | jest emission off: same titles, outcomes and exit status as the default runner, no file                                                                                                                                                                                                                                | Integration | P1       | FR-003-AC-2                | ✅ Passing |
| TC-036  | jest emission on, in workers and in band: each test once with its distinct ids, none inferred                                                                                                                                                                                                                          | Integration | P1       | FR-003-AC-3                | ✅ Passing |
| TC-037  | jest symbols, files and outcomes for every registration shape, JavaScript and TypeScript, equal `quire coverage --json`                                                                                                                                                                                                | Integration | P1       | FR-003-AC-4                | ✅ Passing |
| TC-038  | jest failing test keeps its ids; retried test carries the last attempt's outcome and ids                                                                                                                                                                                                                               | Integration | P1       | FR-003-AC-5                | ✅ Passing |
| TC-039  | jest `test.concurrent` and `test.concurrent.each` interleaved, with two equal titles, each carry exactly their own ids                                                                                                                                                                                                 | Integration | P1       | FR-003-AC-6                | ✅ Passing |
| TC-040  | jest call outside any test, after its test finished, or without a context fails the run, caught or not, and writes no file                                                                                                                                                                                             | Integration | P1       | FR-003-AC-7                | ✅ Passing |
| TC-041  | jest reporter without the runner fails the run naming `testRunner`, with and without a `trace()` call                                                                                                                                                                                                                  | Integration | P1       | FR-003-AC-8                | ✅ Passing |
| TC-042  | jest `each` whose template cannot be recovered fails the run naming the test, and writes no file                                                                                                                                                                                                                       | Integration | P1       | FR-003-AC-9                | ✅ Passing |
| TC-043  | jest suite -> `quoin evidence record` binds; failing variant binds nothing                                                                                                                                                                                                                                             | E2E         | P1       | FR-003-AC-10               | ✅ Passing |
| TC-044  | jest test files bind statically in `quire matrix`, with and without the import                                                                                                                                                                                                                                         | Integration | P1       | FR-003-AC-11               | ✅ Passing |
| TC-045  | Fixture repository with the built package: one run and one record bind every named criterion, all `tagged` in `quire matrix`                                                                                                                                                                                           | E2E         | P1       | FR-004-AC-1                | ✅ Passing |
| TC-046  | An unnamed criterion and one named only by an unmatched test case id are neither `tagged` nor bound                                                                                                                                                                                                                    | Integration | P1       | FR-004-AC-2                | ✅ Passing |
| TC-047  | The record after a run without `QUIRE_TRACE_EMIT=1` binds nothing and exits 1: vitest for entries without ids, jest for a missing file                                                                                                                                                                                 | E2E         | P1       | FR-004-AC-3                | ✅ Passing |
| TC-048  | `quire matrix` over this repository reports every `Test` criterion `tagged`                                                                                                                                                                                                                                            | Integration | P1       | FR-004-AC-4                | ✅ Passing |
| TC-049  | A refused call after the last test of its file, caught or not, or while an all-skipped file loads fails the run and writes no file                                                                                                                                                                                     | Integration | P1       | FR-001-AC-17               | ✅ Passing |
| TC-050  | With `isolate: false`, a late call of one file is refused while a later file's test runs, and is not that test's                                                                                                                                                                                                       | Integration | P1       | FR-001-AC-17               | ✅ Passing |
| TC-051  | A killed vitest run leaves no result file where an earlier run left one                                                                                                                                                                                                                                                | Integration | P1       | FR-001-AC-18               | ✅ Passing |
| TC-052  | jest: a call by a failed or timed-out attempt during the next attempt fails the run                                                                                                                                                                                                                                    | Integration | P1       | FR-003-AC-5                | ✅ Passing |
| TC-053  | jest: a call after its file finished fails the run, in band and in a worker                                                                                                                                                                                                                                            | Integration | P1       | FR-003-AC-7                | ✅ Passing |
| TC-054  | A killed jest run leaves no result file where an earlier run left one                                                                                                                                                                                                                                                  | Integration | P1       | FR-003-AC-12               | ✅ Passing |
| TC-055  | An older `jest-circus` runs with emission off and is refused once, naming both versions, with emission on                                                                                                                                                                                                              | Integration | P1       | FR-003-AC-13               | ✅ Passing |
| TC-056  | jest runner without the reporter fails the run naming `reporters`, in band and in workers                                                                                                                                                                                                                              | Integration | P1       | FR-003-AC-14               | ✅ Passing |
| TC-057  | A test case id that a Verification cell names binds its criterion and the record exits 0                                                                                                                                                                                                                               | E2E         | P1       | FR-004-AC-2                | ✅ Passing |
| TC-058  | `make test-evidence` records a failed run and fails, and binds a passing one, for vitest and jest                                                                                                                                                                                                                      | E2E         | P1       | FR-004-AC-6                | ✅ Passing |
| TC-059  | Every id a `trace()` call of this repository's tests names is a criterion or constraint                                                                                                                                                                                                                                | Static      | P1       | FR-004-AC-7                | ✅ Passing |

## Constraint Coverage

| Constraint   | Covering evidence                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| FR-001-CON-1 | Inspection — the reporter writes the file once during the run and no step rewrites it (also exercised by TC-009)             |
| FR-002-CON-1 | Inspection — no flag on `trace`; inspected, holds (PLAT-866 review SR-014)                                                   |
| FR-002-CON-2 | Inspection — no production `trace` export; inspected, holds (PLAT-866 review SR-014)                                         |
| FR-002-CON-3 | Inspection — the package parses no source; inspected, holds (PLAT-866 review SR-014)                                         |
| FR-002-CON-4 | TC-024 — no kind list in the package, `ZZ-001` accepted                                                                      |
| FR-002-CON-5 | Inspection — the root re-exports neither `trace` nor `TraceReporter`; inspected, holds (PLAT-866 review SR-014)              |
| FR-003-CON-1 | Inspection — the entries use `testRunner`, `reporters`, `handleTestEvent`, `expect.getState()` and `jest-circus/runner` only |
| FR-003-CON-2 | Inspection — the ids travel on the result object; the reporter reads no file but test sources                                |
| FR-004-AC-5  | Inspection — README, "Tracing a repository end to end"                                                                       |

## Unbacked Rows

| Row                              | Reason                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------ |
| TC-001..TC-059                   | A `trace()` call names no test case id (FR-004)                                |
| FR-004-AC-5                      | Inspection; no test asserts it                                                 |
| StR-001-VC-1..3, StR-002-VC-1..2 | Shown by the tests named below; a `trace()` call names no validation criterion |

## Stakeholder Validation

| ID           | Traces To      | Validation                                        | Status |
| ------------ | -------------- | ------------------------------------------------- | ------ |
| StR-001-VC-1 | US-001; FR-001 | Demonstration — covered by TC-011                 | ✅     |
| StR-001-VC-2 | FR-001         | Demonstration — covered by TC-011 failing variant | ✅     |
| StR-001-VC-3 | FR-001         | Demonstration — covered by TC-030 and TC-033      | ✅     |
| StR-002-VC-1 | US-002; FR-002 | Demonstration — covered by TC-023                 | ✅     |
| StR-002-VC-2 | FR-002         | Demonstration — covered by TC-015 and TC-020      | ✅     |

## Verification Status

TC-001..TC-013 are implemented in `tests/reporter.test.ts` (and `tests/cost.test.ts`
for TC-010) and pass. Each runs vitest in a subprocess over a fixture suite and
reads the JUnit file the reporter wrote. TC-014..TC-019, TC-021, TC-022 and TC-024..TC-027 are in
`tests/implementing.test.ts`, TC-020, TC-028 and TC-029 in `tests/entries.test.ts`,
and all pass. TC-023 is in `tests/binding.test.ts`; it finds the `spec-artifacts-process` module through
`IX_FILAMENT_MODULES_PATH` (never copied into this repo) and is skipped when `quire` is not on `PATH` or no module there declares
`typescript_decorator` and `typescript_wrapper`. TC-005 compares the reporter's symbols with `quire coverage --json`, and
TC-011 runs `quoin evidence record`; each is reported as skipped when its tool is not on `PATH`. TC-030..TC-033
and TC-049..TC-051 are in `tests/concurrent.test.ts`, TC-034..TC-044 and TC-052..TC-056 in
`tests/jest.test.ts`, and TC-045..TC-048 and TC-057..TC-059 in `tests/repository.test.ts`; those that run `quire` or `quoin` are skipped when the tool is not on `PATH`.

TC-010 times wall-clock and is skipped unless `QUIRE_PERF_TESTS=1` is set, since
wall-clock varies with host load. FR-001-AC-10 is therefore verified only on an
opt-in run, which passes on an uncontended host.
