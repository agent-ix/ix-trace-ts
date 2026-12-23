---
type: master-requirements
name: ix-trace-ts
org: agent-ix
component_type: typescript-vitest-reporter
implementation_language: typescript
tags:
  - traceability
  - vitest
  - evidence
depends_on: []
standards_alignment:
  - iso-iec-ieee-29148
relationships:
  - target: "ix://agent-ix/quoin/FR-120"
    type: "depends_on"
    cardinality: "1:1"
  - target: "ix://agent-ix/quire-rs/FR-051"
    type: "depends_on"
    cardinality: "1:1"
  - target: "ix://agent-ix/quire-rs/FR-062"
    type: "depends_on"
    cardinality: "1:1"
security_critical: false
---

# Master Requirements Specification

## Purpose

This document specifies `ix-trace-ts`, a TypeScript package providing a typed
`trace(...ids)` helper and reporters for vitest and jest. A test names the specification ids
it verifies by calling `trace`, and, when asked, the reporter writes those ids
into JUnit XML so that `quoin evidence record` can bind them to a result.

The static side already exists: `quire-rs` FR-051 binds `trace("FR-001-AC-1")`
from the syntax tree with no code executed, but the helper was an undefined
symbol, so the canonical form did not compile. The JUnit reader in the evidence
adapter reads a `trace` property and nothing in the TypeScript ecosystem writes
one. The contract a writer must meet is the Emitter contract (E-1..E-10) of
[Quoin FR-120](ix://agent-ix/quoin/FR-120); this package is its vitest and jest binding.

## Scope

### In Scope

- A real exported, type-checked `trace(...ids: string[]): void` helper.
- A vitest reporter that, while `QUIRE_TRACE_EMIT=1`, writes the JUnit file with
  a `trace` property on each test that declared ids.
- Attribution of each `trace()` call to its own test, also when tests run
  concurrently, and a failed run when a call's test cannot be told.
- A jest helper, runner and reporter that do the same for a jest suite.
- What a TypeScript repository contains to trace end to end.
- The symbol the reporter writes for each case (`name`, `classname`, `file`), so
  the execution view joins the static view.
- `implementing(...ids)`, the decorator and wrapper a production class, method or
  function carries to declare the ids it implements, returning every declaration
  unchanged and importing no test runner, from a package root that exports it alone,
  with `trace` and the reporter on the `/vitest` subpath.
- The package's stated limits: `node:test` unsupported and the amended E-4 exception.

### Out of Scope

- **`node:test`.** Node's built-in runner (`node --test`) has no reporter from this
  package. Its JUnit report carries no `trace` property, so evidence from it binds no
  criteria. The supported runners are vitest and jest. Revisited by amendment when a `node:test`
  reporter is specified.
- **Declaring ids at registration.** Only a call inside the test body is
  supported.
- **Which ids exist.** The kind vocabulary is declared by the module. `trace`
  checks type only; `implementing` also checks that an id is id-shaped and never
  checks membership.
- **Static binding.** Reading `trace(...)` from the syntax tree is `quire-rs`
  FR-051, and reading `implementing(...)` is `quire-rs` FR-062, whose declared
  forms are `spec-artifacts-process` FR-004.
- **A production `trace` construct.** Evidence is declared by `trace(...)` only;
  scope and evidence stay separate constructs.
- **Structural scope on a `function` declaration.** The language admits no
  decorator there; the wrapper form on an arrow-valued binding is the construct.
- **Other languages.** The Rust and Python emitters are `ix-trace-rs` and
  `ix-trace-py`. `QUIRE_TRACE_EMIT` is the enable name for the pytest and
  TypeScript emitters only; the Rust emitter is enabled by a cargo feature.

## System Overview

### System Description

Under vitest, `trace` finds its test through the asynchronous context that a setup
file, added by the reporter, runs each test in, and writes the ids to that test's
`meta`, which vitest carries to the reporter. Under jest it finds the test through
jest's own test identity, and the package's runner adds the ids to the result jest
hands its reporters. The vitest reporter, while enabled, enables vitest's task location, writes the JUnit file
itself with the runner's own outcome per test, and renames each case to the
extractor's `qualified_name`; the jest reporter does the same. While not enabled all are inert and the package
has no runtime dependency beyond the runner. Separately, `implementing(...ids)`
returns a function that serves as a decorator or a wrapper, checks each id's shape,
and returns or leaves unchanged what it marks; it imports nothing beyond the
language runtime, so production code uses it where no test runner is installed.

### Interfaces

The package root exports `implementing` only. The subpath
`@agent-ix/ix-trace-ts/vitest` exports the `trace` helper and the reporter, and
`@agent-ix/ix-trace-ts/jest`, `/jest/runner` and `/jest/reporter` are the jest entries. The
environment variable `QUIRE_TRACE_EMIT` enables emission.

## Requirements Architecture

### Requirement Groups

- **Functional** — the helper and reporter for vitest
  ([FR-001](./functional/FR-001-vitest-trace-helper-and-reporter.md)) and for jest
  ([FR-003](./functional/FR-003-jest-trace-helper-runner-and-reporter.md)).
- **Functional (repository)** — what a traced TypeScript repository contains
  ([FR-004](./functional/FR-004-traced-typescript-repository.md)).
- **Functional (scope)** — the production `implementing` construct
  ([FR-002](./functional/FR-002-implementing-construct.md)).
- **Stakeholder** — the need the package answers
  ([StR-001](./stakeholder/StR-001-typescript-tests-bind-ids-at-run-time.md)),
  reached through
  [US-001](./usecase/US-001-run-a-tagged-suite-and-record-its-evidence.md); and
  [StR-002](./stakeholder/StR-002-typescript-production-code-declares-the-ids-it-implements.md),
  reached through
  [US-002](./usecase/US-002-declare-the-ids-a-production-symbol-implements.md).

### Traceability Approach

Every acceptance criterion is traced from the Test Matrix (`spec/tests.md`) to a
test carrying the id. The package marks its own tests with its own helper.

## References

- [Quoin FR-120](ix://agent-ix/quoin/FR-120) — the `trace` mark and the Emitter
  contract (E-1..E-10) this package binds for vitest and jest, including the amended E-4
  exception.
- [quire-rs FR-051](ix://agent-ix/quire-rs/FR-051) — the marker form and the
  `qualified_name` the reporter must equal (FR-051-AC-47), and the end-to-end
  demonstration of the emitter chain (FR-051-AC-48).
- [quire-rs FR-062](ix://agent-ix/quire-rs/FR-062) — the `implements` relation and
  the `typescript_decorator` and `typescript_wrapper` syntax positions that bind
  the construct.
- ISO/IEC/IEEE 29148:2018 — requirements engineering, the shape these artifacts
  follow.
