import { afterAll, describe, expect, it } from "vitest";

import { trace } from "../src/vitest";
import {
  type Emit,
  REPO,
  hasTool,
  linkPackage,
  makeProject,
  matrixStatus,
  recordEvidence,
  removeProject,
  requirement,
  runJest,
  runVitest,
} from "./support/run";

const hasQuire = hasTool("quire");
const hasBoth = hasQuire && hasTool("quoin");

const projects: string[] = [];
afterAll(() => projects.forEach(removeProject));

/**
 * A repository holding what FR-004 lists. Tests name AC-1 and AC-2 and none names
 * AC-3. `extra` is one more test.
 */
function repository(runner: "vitest" | "jest", extra = ""): string {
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
    "spec/functional/FR-001-greeting.md": requirement("FR-001", [
      "FR-001-AC-1",
      "FR-001-AC-2",
      "FR-001-AC-3",
    ]),
    "tests/greet.test.ts": `${runner === "vitest" ? `import { it } from "vitest";\n` : ""}import { trace } from "@agent-ix/ix-trace-ts/${runner}";
it("greets", () => { trace("FR-001-AC-1"); });
it.concurrent("refuses", async () => { trace("FR-001-AC-2"); });
${extra}
`,
  });
  projects.push(dir);
  linkPackage(dir);
  return dir;
}

const run = (runner: "vitest" | "jest", dir: string, emit: Emit) =>
  runner === "vitest"
    ? runVitest(dir, { emit, ownConfig: true })
    : runJest(dir, { emit });

describe("FR-004 traced repository", { timeout: 120_000 }, () => {
  for (const [runner, tool] of [
    ["vitest", "vitest 4.1.12"],
    ["jest", "jest 30.5.2"],
  ] as const) {
    it.skipIf(!hasBoth)(
      `TC-045 ${runner}: one run and one record bind every criterion the tests name`,
      async () => {
        trace("FR-004-AC-1", "TC-045");
        const dir = repository(runner);
        const result = await run(runner, dir, "1");
        expect(result.code, result.output).toBe(0);
        expect(await recordEvidence(dir, tool)).toEqual({
          code: 0,
          bound: ["FR-001-AC-1", "FR-001-AC-2"],
          warning: "",
        });
        expect(await matrixStatus(dir)).toMatchObject({
          "FR-001-AC-1": "tagged",
          "FR-001-AC-2": "tagged",
        });
      },
    );
  }

  it.skipIf(!hasBoth)(
    "TC-046 a criterion no test names, or only a test case id stands for, is neither tagged nor bound",
    async () => {
      trace("FR-004-AC-2", "TC-046");
      const dir = repository(
        "vitest",
        `it("shortens (AC-3)", () => { trace("TC-003"); });`,
      );
      const bare = repository("vitest");
      for (const [project, code, warning] of [
        [bare, 0, ""],
        [dir, 1, "warning: unmatched trace ids: TC-003"],
      ] as const) {
        await run("vitest", project, "1");
        expect(await recordEvidence(project, "vitest 4.1.12")).toEqual({
          code,
          bound: ["FR-001-AC-1", "FR-001-AC-2"],
          warning,
        });
        expect((await matrixStatus(project))["FR-001-AC-3"]).toBe("untagged");
      }
    },
  );

  it.skipIf(!hasBoth)(
    "TC-047 the record of a run without QUIRE_TRACE_EMIT=1 binds nothing and exits 1",
    async () => {
      trace("FR-004-AC-3", "TC-047");
      const dir = repository("vitest");
      const result = await run("vitest", dir, undefined);
      expect(result.code, result.output).toBe(0);
      const evidence = await recordEvidence(dir, "vitest 4.1.12");
      expect(evidence).toMatchObject({ code: 1, bound: [] });
      expect(evidence.warning).toContain("no entry carries a trace id");
    },
  );

  it.skipIf(!hasQuire)(
    "TC-048 every criterion of this repository verified by Test is tagged",
    async () => {
      trace("FR-004-AC-4", "TC-048");
      const status = Object.entries(await matrixStatus(REPO)).filter(([id]) =>
        /^FR-\d+-AC-\d+$/.test(id),
      );
      expect(status.length).toBeGreaterThan(40);
      // `method-without-symbol`: verified by a method that has no test.
      expect(status.filter(([, state]) => state !== "tagged")).toEqual([
        ["FR-004-AC-5", "method-without-symbol"],
      ]);
    },
  );
});
