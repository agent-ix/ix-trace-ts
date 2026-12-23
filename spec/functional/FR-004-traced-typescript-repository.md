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
| Tags            | `trace("<criterion id>")` in the body of each test that verifies a criterion, with double-quoted literal ids, each the id of a criterion in `spec/`.                                                                                 |
| Matrix          | The matrix is the one `quire matrix` computes from the acceptance criteria in `spec/` and the tags in the tests. Every criterion whose verification method is `Test` is backed by at least one test tagged with that criterion's id. |
| Evidence run    | A run of the whole suite with `QUIRE_TRACE_EMIT=1`, for vitest `QUIRE_TRACE_EMIT=1 vitest run`.                                                                                                                                      |
| Evidence record | After the run: `quoin evidence record --suite <suite id> --tool "<runner> <version>" --adapter junit --results junit.xml`, where the version is the exact semantic version of the runner that ran, such as `vitest 4.1.12`.          |

A test case id such as `TC-001` backs no criterion, alone or beside a criterion id.
`quoin evidence record` reports an id that names no obligation as unmatched and exits 1,
after binding the ids that match (Quoin [FR-030](ix://agent-ix/quoin/FR-030)), so a
repository whose record step must succeed declares criterion ids only.

A criterion that depends on a missing element is not `tagged` in the matrix or not bound
in the evidence record; it is never reported as satisfied.

## Rationale

Each tool checks its own part, and a repository that lacks one part still passes its
tests. A suite without the reporter, a run without the variable and a test tagged
only with a test case id all look healthy until the evidence is read.

## Acceptance Criteria

| ID          | Criteria                                                                                                                                                                                                                                                                                         | Verification |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| FR-004-AC-1 | In a fixture repository that holds exactly the elements above and imports the built package by its package name, one evidence run and one evidence record bind every criterion its tests name, the record exits 0, and `quire matrix` reports each of them as `tagged`, for vitest and for jest. | Test         |
| FR-004-AC-2 | In that repository, a criterion that no test names, and one whose test carries only a test case id, are not reported as `tagged` by `quire matrix` and are not bound by the evidence record, which exits 1 naming the test case id.                                                              | Test         |
| FR-004-AC-3 | The same evidence record made from a run without `QUIRE_TRACE_EMIT=1` binds no criterion and exits 1, reporting that no entry carries a trace id.                                                                                                                                                | Test         |
| FR-004-AC-4 | `quire matrix` over this repository reports every acceptance criterion whose verification method is `Test` as `tagged`.                                                                                                                                                                          | Test         |
| FR-004-AC-5 | The README states each element of the table for vitest and for jest: the install command, the runner configuration, a tagged test, the evidence run and the evidence record.                                                                                                                     | Inspection   |

## Dependencies

- **Upstream**: [FR-001](./FR-001-vitest-trace-helper-and-reporter.md) and [FR-003](./FR-003-jest-trace-helper-runner-and-reporter.md) (the emitters); [Quoin FR-120](ix://agent-ix/quoin/FR-120) (what the evidence record reads); [quire-rs FR-051](ix://agent-ix/quire-rs/FR-051) (the static binding the matrix uses).
- **Upstream**: [US-001](../usecase/US-001-run-a-tagged-suite-and-record-its-evidence.md), which traces to [StR-001](../stakeholder/StR-001-typescript-tests-bind-ids-at-run-time.md).
- **Sibling**: `ix-trace-py`, which owns the same contract for a Python repository.
