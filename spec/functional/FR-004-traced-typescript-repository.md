---
id: FR-004
title: "A TypeScript repository traces end to end from its specification to recorded evidence"
type: FR
relationships:
  - target: "ix://agent-ix/ix-trace-ts/StR-001"
    type: "implements"
    cardinality: "1:1"
  - target: "ix://agent-ix/ix-trace-ts/US-001"
    type: "implements"
    cardinality: "1:1"
  - target: "ix://agent-ix/quoin/FR-120"
    type: "consumes"
    cardinality: "1:1"
  - target: "ix://agent-ix/quire-rs/FR-051"
    type: "consumes"
    cardinality: "1:1"
---

# FR-004: A TypeScript repository traces end to end from its specification to recorded evidence

## Description

A TypeScript repository that holds the elements below SHALL have each acceptance
criterion its tests name bound to the outcome of the run. This requirement is the one
statement of what such a repository contains; a project template that generates one
implements it. The package's part of each element is specified in
[FR-001](./FR-001-vitest-trace-helper-and-reporter.md) for vitest and
[FR-003](./FR-003-jest-trace-helper-runner-and-reporter.md) for jest.

| Element         | What the repository contains                                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dependency      | `@agent-ix/ix-trace-ts` as a development dependency, beside its test runner. It is a runtime dependency only where production code imports `implementing` ([FR-002](./FR-002-implementing-construct.md)).                            |
| Reporter        | The package's reporter in the runner's configuration, with `outputFile` set to `junit.xml`, which puts the JUnit output at the root of the repository. jest also needs the package's runner.                                         |
| Tags            | `trace("<criterion id>")` in the body of each test that verifies a criterion, with double-quoted literal ids. Which ids may be named is stated under Behavior.                                                                       |
| Matrix          | The matrix is the one `quire matrix` computes from the acceptance criteria in `spec/` and the tags in the tests. Every criterion whose verification method is `Test` is backed by at least one test tagged with that criterion's id. |
| Suite           | The suite, declared in `spec/evidence/suites.md` with an id such as `SUITE-001`.                                                                                                                                                     |
| Evidence run    | A run of the whole suite with `QUIRE_TRACE_EMIT=1`, for vitest `QUIRE_TRACE_EMIT=1 vitest run` and for jest `QUIRE_TRACE_EMIT=1 jest`, after any `junit.xml` of an earlier run is deleted.                                           |
| Evidence record | `quoin evidence record --suite <suite id> --tool "<runner> <version>" --adapter junit --results junit.xml`, where the version is the exact semantic version of the runner that ran, such as `vitest 4.1.12`.                         |

## Behavior

### The job that tests and records

The repository SHALL run the evidence record after the evidence run whether the tests
passed or failed. The job that does both SHALL end as failed when either of them
failed. In GitHub Actions the record step carries `if: ${{ !cancelled() }}`; in this
repository `make test-evidence` is the job.

A failed run is evidence too: Quoin records it and binds nothing to a failed test. A
job that skips the record step leaves the last passing run as the latest record.

The two runners differ when the evidence run lacks `QUIRE_TRACE_EMIT=1`. vitest's
reporter writes the plain JUnit file, which is recorded without binding anything, and
the record step exits 1. jest's reporter writes no file, so the record step fails and
records nothing.

### Ids a test names

A `trace()` call in the repository SHALL name only ids that the repository's
specification declares. It can be any id that the repository's specification declares,
for example that of an acceptance criterion, a constraint, a test case or a stakeholder
requirement's validation criterion. That is the one rule of
[Quoin FR-120](ix://agent-ix/quoin/FR-120), "Which ids a test may carry", and Quire
follows it too.

- A criterion or constraint is bound by its own id, and `quire matrix` shows it as
  `tagged` only when a test names that id.
- A test case or validation criterion row is backed by its own id in `quire coverage`.
  `quoin evidence record` lists such an id as declared and exits 0. Where the
  Verification cell of a criterion names the test case, Quoin binds the criterion through
  it instead ([Quoin FR-030-AC-15](ix://agent-ix/quoin/FR-030)).
- `quoin evidence record` exits 1 when a result carries an id that the specification does
  not declare. It still records the run and binds the ids that match (Quoin
  FR-030-AC-32).

Quoin before v0.54.0 exits 1 on every id that binds no criterion.

A criterion that depends on a missing element is not `tagged` in the matrix or not bound
in the evidence record; it is never reported as satisfied.

## Rationale

Each tool checks its own part, and a repository that lacks one part still passes its
tests. A suite without the reporter, a run without the variable, a failed run that is
never recorded and a test tagged only with an unmatched id all look healthy until the evidence is read.

## Acceptance Criteria

| ID          | Criteria                                                                                                                                                                                                                                                                                                                                                                                                                                              | Verification |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| FR-004-AC-1 | In a fixture repository that holds exactly the elements above and imports the built package by its package name, one evidence run and one evidence record bind every criterion its tests name, the record exits 0, and `quire matrix` reports each of them as `tagged`, for vitest and for jest.                                                                                                                                                      | Test         |
| FR-004-AC-2 | In that repository, a criterion that no test names, and one whose test carries only a test case id that no Verification cell names, are not reported as `tagged` by `quire matrix` and are not bound by the evidence record. The record exits 0 when the specification declares that test case, and exits 1 naming the id when it does not. Where the criterion's Verification cell names that test case, the record binds the criterion and exits 0. | Test         |
| FR-004-AC-3 | The evidence record made after a run without `QUIRE_TRACE_EMIT=1` binds no criterion and exits 1. For vitest it reports that no entry carries a trace id; for jest it reports that it cannot read `junit.xml`.                                                                                                                                                                                                                                        | Test         |
| FR-004-AC-4 | `quire matrix` over this repository reports every acceptance criterion whose verification method is `Test` as `tagged`.                                                                                                                                                                                                                                                                                                                               | Test         |
| FR-004-AC-5 | The README states each element of the table for vitest and for jest: the install command, the runner configuration, a tagged test, the evidence run and the evidence record, and that the record step runs after failed tests.                                                                                                                                                                                                                        | Inspection   |
| FR-004-AC-6 | The job that tests and records, run with a tagged test made to fail, still records the run, whose failed entry binds nothing, and ends as failed; with the tests passing it records, binds and ends as passed; for vitest and for jest.                                                                                                                                                                                                               | Test         |
| FR-004-AC-7 | Every id a `trace()` call of this repository's own tests names is declared in this repository's specification, so the record of its own passing run exits 0.                                                                                                                                                                                                                                                                                          | Test         |

## Dependencies

- **Upstream**: [FR-001](./FR-001-vitest-trace-helper-and-reporter.md) and [FR-003](./FR-003-jest-trace-helper-runner-and-reporter.md) (the emitters); [Quoin FR-120](ix://agent-ix/quoin/FR-120) (what the evidence record reads); [quire-rs FR-051](ix://agent-ix/quire-rs/FR-051) (the static binding the matrix uses).
- **Upstream**: [US-001](../usecase/US-001-run-a-tagged-suite-and-record-its-evidence.md), which traces to [StR-001](../stakeholder/StR-001-typescript-tests-bind-ids-at-run-time.md).
- **Sibling**: `ix-trace-py`, which owns the same contract for a Python repository.
