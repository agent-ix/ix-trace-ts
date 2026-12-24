import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";
import { afterAll, describe, expect, it } from "vitest";

import { trace } from "../src/vitest";
import {
  type Emit,
  JEST,
  REPO,
  VITEST,
  configureJest,
  declaredIds,
  fixtureEnv,
  hasTool,
  linkPackage,
  makeProject,
  matrixStatus,
  recordEvidence,
  removeProject,
  requirement,
  runJest,
  runVitest,
  status,
} from "./support/run";

const hasQuire = hasTool("quire");
const hasBoth = hasQuire && hasTool("quoin");

const RUNNERS = [
  ["vitest", "vitest 4.1.12"],
  ["jest", "jest 30.5.2"],
] as const;
type Runner = (typeof RUNNERS)[number][0];

const projects: string[] = [];
afterAll(() => projects.forEach(removeProject));

// Ids of a fixture are assembled, so that no fixture tags a criterion of this
// repository.
const ac = (n: number) => `FR-001-AC-${n}`;

/**
 * A repository with every element the requirement lists. Its tests name the first
 * two of three criteria. `extra` is one more test and `verification` the
 * Verification cells that are not `Test`.
 */
function repository(
  runner: Runner,
  extra = "",
  verification: Record<string, string> = {},
): string {
  const dir = makeProject({
    "package.json": JSON.stringify({
      name: "traced",
      private: true,
      devDependencies: { "@agent-ix/ix-trace-ts": "*", [runner]: "*" },
    }),
    "vitest.config.mts": `import { TraceReporter } from "@agent-ix/ix-trace-ts/vitest";
export default {
  test: { reporters: [new TraceReporter({ outputFile: "junit.xml" })] },
};
`,
    "spec/functional/FR-001-greeting.md": requirement(
      "FR-001",
      [1, 2, 3].map(ac),
      verification,
    ),
    "spec/evidence/suites.md": `---
id: SR-001
type: SuiteRegistry
title: "suite registry"
---

# SR-001: suite registry

## Suites

| ID | Name | Command | Tool | Evidence Kind |
| --- | --- | --- | --- | --- |
| SUITE-001 | ${runner} | \`QUIRE_TRACE_EMIT=1 ${runner}\` | ${runner} | Unit |
`,
    "tests/greet.test.ts": `${runner === "vitest" ? `import { it } from "vitest";\n` : ""}import { trace } from "@agent-ix/ix-trace-ts/${runner}";
it("greets", () => { trace("${ac(1)}"); });
it.concurrent("refuses", async () => { trace("${ac(2)}"); });
${extra}
`,
  });
  projects.push(dir);
  linkPackage(dir);
  return dir;
}

const run = (runner: Runner, dir: string, emit: Emit) =>
  runner === "vitest"
    ? runVitest(dir, { emit, ownConfig: true })
    : runJest(dir, { emit });

describe("FR-004 traced repository", { timeout: 120_000 }, () => {
  for (const [runner, tool] of RUNNERS) {
    it.skipIf(!hasBoth)(
      `TC-045 ${runner}: one run and one record bind every criterion the tests name`,
      async () => {
        trace("FR-004-AC-1");
        const dir = repository(runner);
        const result = await run(runner, dir, "1");
        expect(result.code, result.output).toBe(0);
        expect(await recordEvidence(dir, tool)).toEqual({
          code: 0,
          bound: [ac(1), ac(2)],
          warning: "",
        });
        expect(await matrixStatus(dir)).toMatchObject({
          [ac(1)]: "tagged",
          [ac(2)]: "tagged",
        });
      },
    );
  }

  const testCaseOnly = `it("shortens (AC-3)", () => { trace("TC-${"003"}"); });`;

  it.skipIf(!hasBoth)(
    "TC-046 a criterion no test names, or only an undeclared test case id, is neither tagged nor bound",
    async () => {
      trace("FR-004-AC-2");
      for (const [dir, code, warning] of [
        [repository("vitest"), 0, ""],
        [
          repository("vitest", testCaseOnly),
          1,
          "warning: unmatched trace ids: TC-003",
        ],
      ] as const) {
        await run("vitest", dir, "1");
        expect(await recordEvidence(dir, "vitest 4.1.12")).toEqual({
          code,
          bound: [ac(1), ac(2)],
          warning,
        });
        expect((await matrixStatus(dir))[ac(3)]).toBe("untagged");
      }
    },
  );

  it.skipIf(!hasBoth)(
    "TC-060 a declared test case id that no Verification cell names binds nothing and the record exits 0",
    async () => {
      trace("FR-004-AC-2");
      const dir = repository("vitest", testCaseOnly);
      writeFileSync(join(dir, "spec/tests.md"), testMatrix(`TC-${"003"}`));
      await run("vitest", dir, "1");
      expect(await recordEvidence(dir, "vitest 4.1.12")).toEqual({
        code: 0,
        bound: [ac(1), ac(2)],
        warning: "",
      });
      expect((await matrixStatus(dir))[ac(3)]).toBe("untagged");
    },
  );

  it.skipIf(!hasBoth)(
    "TC-057 a test case id the criterion's Verification cell names binds that criterion",
    async () => {
      trace("FR-004-AC-2");
      const dir = repository("vitest", testCaseOnly, {
        [ac(3)]: `Test (TC-${"003"})`,
      });
      await run("vitest", dir, "1");
      expect(await recordEvidence(dir, "vitest 4.1.12")).toEqual({
        code: 0,
        bound: [ac(1), ac(2), ac(3)],
        warning: "",
      });
      expect((await matrixStatus(dir))[ac(3)]).toBe("untagged");
    },
  );

  for (const [runner, tool, warning] of [
    [...RUNNERS[0], "no entry carries a trace id"],
    [...RUNNERS[1], "cannot read junit.xml"],
  ]) {
    it.skipIf(!hasBoth)(
      `TC-047 ${runner}: the record after a run without QUIRE_TRACE_EMIT=1 binds nothing and exits 1`,
      async () => {
        trace("FR-004-AC-3");
        const dir = repository(runner as Runner);
        const result = await run(runner as Runner, dir, undefined);
        expect(result.code, result.output).toBe(0);
        const evidence = await recordEvidence(dir, tool);
        expect(evidence).toMatchObject({ code: 1, bound: [] });
        expect(evidence.warning).toContain(warning);
      },
    );
  }

  for (const [runner, tool] of RUNNERS) {
    it.skipIf(!hasBoth || !hasTool("make"))(
      `TC-058 ${runner}: the job records a failed run and fails, and binds a passing one`,
      async () => {
        trace("FR-004-AC-6");
        const command =
          runner === "vitest"
            ? `"${process.execPath}" "${VITEST}" run`
            : `"${process.execPath}" "${JEST}" --config jest.config.json`;
        const job = async (extra: string) => {
          const dir = repository(runner, extra);
          if (runner === "jest") configureJest(dir);
          const result = await status(
            "make",
            [
              "-f",
              join(REPO, "Makefile"),
              "test-evidence",
              `TEST_RUN=${command}`,
              `TEST_TOOL=${tool}`,
            ],
            { cwd: dir, env: fixtureEnv(undefined) },
          );
          const output = result.stdout + result.stderr;
          return { code: result.code, output, evidence: storedEvidence(dir) };
        };
        const passing = await job("");
        expect(passing.code, passing.output).toBe(0);
        expect(passing.evidence).toEqual({
          entries: { greets: "pass", refuses: "pass" },
          bound: [ac(1), ac(2)],
        });

        const failing = await job(
          `it("fails", () => { trace("${ac(3)}"); throw new Error("no"); });`,
        );
        expect(failing.code).not.toBe(0);
        expect(failing.evidence).toEqual({
          entries: { greets: "pass", refuses: "pass", fails: "fail" },
          bound: [ac(1), ac(2)],
        });
      },
    );
  }

  it.skipIf(!hasQuire)(
    "TC-048 every criterion of this repository verified by Test is tagged",
    async () => {
      trace("FR-004-AC-4");
      const states = Object.entries(await matrixStatus(REPO)).filter(([id]) =>
        /^FR-\d+-AC-\d+$/.test(id),
      );
      expect(states.length).toBeGreaterThan(40);
      // `method-without-symbol`: verified by a method that has no test.
      expect(states.filter(([, state]) => state !== "tagged")).toEqual([
        ["FR-004-AC-5", "method-without-symbol"],
      ]);
    },
  );

  it.skipIf(!hasQuire)(
    "TC-059 every id a test of this repository names is declared in its specification",
    async () => {
      trace("FR-004-AC-7");
      const declared = await declaredIds(REPO);
      const ids = readdirSync(join(REPO, "tests"))
        .filter((name) => name.endsWith(".test.ts"))
        .flatMap((name) => tracedIds(join(REPO, "tests", name)));
      expect(ids.length).toBeGreaterThan(40);
      expect(ids.filter((id) => !declared.has(id))).toEqual([]);
    },
  );
});

/** A Test Matrix document whose one row is the test case `id`. */
const testMatrix = (id: string) => `---
id: TM-001
type: TestMatrix
title: "Test Matrix"
---

# Test Matrix

## Test Case Summary

| Test ID | Title | Type | Priority | Traces To | Status |
| --- | --- | --- | --- | --- | --- |
| ${id} | Shortens | Unit | P1 | ${ac(3)} | ✅ |
`;

/** What quoin has stored of the one run recorded in `dir`. */
function storedEvidence(dir: string) {
  const store = join(dir, "spec/evidence");
  const read = (path: string) =>
    JSON.parse(readFileSync(join(store, path), "utf8"));
  const [run, ...others] = readdirSync(join(store, "runs/SUITE-001"));
  expect(others).toEqual([]);
  const { entries } = read(`runs/SUITE-001/${run}`) as {
    entries: { symbol: string; outcome: string }[];
  };
  const { bindings } = read("bindings.json") as {
    bindings: { obligation: string }[];
  };
  return {
    entries: Object.fromEntries(entries.map((e) => [e.symbol, e.outcome])),
    bound: bindings.map((b) => b.obligation).sort(),
  };
}

/** The string arguments of every `trace()` call in a source file. */
function tracedIds(path: string): string[] {
  const ids: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText() === "trace") {
      ids.push(...node.arguments.filter(ts.isStringLiteral).map((a) => a.text));
    }
    ts.forEachChild(node, visit);
  };
  visit(
    ts.createSourceFile(
      path,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    ),
  );
  return ids;
}
