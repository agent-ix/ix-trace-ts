import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { trace } from "../src/vitest";
import {
  REPO,
  type Run,
  exec,
  extractorSymbols,
  hasTool,
  linkPackage,
  makeProject,
  matrixStatus,
  reachable,
  recordEvidence,
  removeProject,
  requirement,
  runJest,
  runJestSuite,
  typeCheck,
} from "./support/run";

const projects: string[] = [];
const project = (files: Record<string, string>) => {
  const dir = makeProject(files);
  projects.push(dir);
  linkPackage(dir);
  return dir;
};
afterAll(() => projects.forEach(removeProject));

const header = `const { trace } = require("@agent-ix/ix-trace-ts/jest");
const { AsyncResource } = require("node:async_hooks");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
`;
const suite = (body: string, args?: string[]) =>
  runJestSuite({ "a.test.js": header + body }, { emit: "1", args });
const byName = (run: Run) =>
  Object.fromEntries(run.cases.map((c) => [c.name, [c.outcome, c.trace]]));

describe("FR-003 jest binding", { timeout: 120_000 }, () => {
  it("TC-034 the jest entries type-check, load by package path and reach no vitest", async () => {
    trace("FR-003-AC-1");
    const dir = project({
      "ok.ts": `import { trace } from "@agent-ix/ix-trace-ts/jest";\ntrace("A-1", "B-2");\n`,
      "bad.ts": `import { trace } from "@agent-ix/ix-trace-ts/jest";\ntrace(1);\n`,
      "a.test.js": `${header}it("loads", () => { trace("L-1"); });\n`,
    });
    const ok = await typeCheck(dir, "ok.ts");
    expect(ok.code, ok.out).toBe(0);
    expect((await typeCheck(dir, "bad.ts")).out).toContain("TS2345");

    const run = await runJest(dir, { emit: "1" });
    expect(run.code, run.output).toBe(0);
    expect(byName(run)).toEqual({ loads: ["pass", ["L-1"]] });

    for (const entry of ["jest", "jest-runner", "jest-reporter"]) {
      const specifiers = reachable(join(REPO, `dist/jest/${entry}.cjs`));
      expect(specifiers.length).toBeGreaterThan(0);
      expect(specifiers.filter((s) => s.includes("vitest"))).toEqual([]);
    }
    const pkg = JSON.parse(readFileSync(join(REPO, "package.json"), "utf8"));
    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.peerDependencies["jest-circus"]).toBeDefined();
    expect(pkg.peerDependenciesMeta["jest-circus"]).toEqual({ optional: true });
  });

  it("TC-035 emission off: same titles, outcomes and exit status as the default runner, no file", async () => {
    trace("FR-003-AC-2");
    const dir = project({
      "a.test.js": `${header}
it("tagged", () => { trace("X-1"); });
it("fails", () => { trace("X-2"); expect(1).toBe(2); });
it.skip("skipped", () => {});
it.todo("later");
test.concurrent("concurrent", async () => { await sleep(5); trace("X-3"); });
it("outside is inert", () => { setTimeout(() => trace("X-4"), 0); });
`,
    });
    const results = async (options: Parameters<typeof runJest>[1]) => {
      const out = join(dir, "results.json");
      const run = await runJest(dir, {
        ...options,
        args: ["--json", "--outputFile", out],
      });
      const { testResults } = JSON.parse(readFileSync(out, "utf8")) as {
        testResults: { assertionResults: Record<string, unknown>[] }[];
      };
      const cases = testResults[0].assertionResults;
      return {
        code: run.code,
        xml: run.xml,
        cases: cases.map((c) => [c.fullName, c.status, c.location]),
        keys: cases.map((c) => Object.keys(c).sort()),
      };
    };
    const baseline = await results({ plain: true });
    expect(baseline.cases).toHaveLength(6);
    for (const emit of [undefined, "0", "true"] as const) {
      expect(await results({ emit })).toEqual({ ...baseline, xml: undefined });
    }
  });

  it("TC-036 emission on, in workers and in band: each test once with its distinct ids, none inferred", async () => {
    trace("FR-003-AC-3");
    const files: Record<string, string> = {};
    for (let f = 0; f < 4; f++) {
      let body = header;
      for (let t = 0; t < 4; t++) {
        body += `it("f${f}t${t}", async () => { trace("ID-${f}-${t}"); await sleep(${(f * 7 + t * 3) % 11}); trace("ID-${f}-${t}", "TWO-${f}-${t}"); });\n`;
      }
      files[`f${f}.test.js`] =
        `${body}it("FR-009-AC-9 none ${f}", () => {});\n`;
    }
    const dir = project(files);
    for (const args of [["--maxWorkers=2"], ["--runInBand"]]) {
      const run = await runJest(dir, { emit: "1", args });
      expect(run.code, run.output).toBe(0);
      expect(run.cases).toHaveLength(20);
      expect(new Set(run.cases.map((c) => c.name)).size).toBe(20);
      for (const c of run.cases) {
        const m = /f(\d)t(\d)/.exec(c.name);
        expect(c.trace).toEqual(
          m ? [`ID-${m[1]}-${m[2]}`, `TWO-${m[1]}-${m[2]}`] : [],
        );
      }
    }
  });

  const shapes = `
describe("outer", () => {
  describe("inner", () => {
    it("nested title", () => { trace("N-1"); });
  });
});
it.each([1, 2])("adds %s", () => { trace("E-1"); });
test.each([[1], [2]])(\`tpl %s\`, () => { trace("E-2"); });
it.each\`
  a | b
  \${1} | \${2}
\`("multi $a $b", () => { trace("E-3"); });
it.each([[1]])(
  "wrapped %s",
  () => { trace("E-4"); },
);
it("plain 100%s \\"q\\"", () => { trace("P-1"); });
it.skip("skipped title", () => { trace("S-1"); });
it.failing("failing title", () => { trace("F-1"); throw new Error("expected"); });
test.concurrent("concurrent title", async () => { trace("C-1"); });
test.concurrent.each([1, 2])("concurrent %s", async () => { trace("C-2"); });
`;
  const shapeFiles = {
    "spec/.keep": "",
    "src/shapes.test.js": `${header}${shapes}`,
    "src/typed.test.ts": `import { trace } from "@agent-ix/ix-trace-ts/jest";

interface Removed {
  // Types are stripped, so positions in the output differ from the source.
  a: number;
}
const value: Removed = { a: 1 };
${shapes}
it("typed title", () => { trace("T-1"); expect(value.a).toBe(1); });
`,
  };
  const shapeSymbols: [string, string, string[]][] = [
    ["nested title", "pass", ["N-1"]],
    ["adds %s", "pass", ["E-1"]],
    ["adds %s", "pass", ["E-1"]],
    ["tpl %s", "pass", ["E-2"]],
    ["tpl %s", "pass", ["E-2"]],
    ["multi $a $b", "pass", ["E-3"]],
    ["wrapped %s", "pass", ["E-4"]],
    ['plain 100%s \\"q\\"', "pass", ["P-1"]],
    ["skipped title", "skip", []],
    ["failing title", "pass", ["F-1"]],
    ["concurrent title", "pass", ["C-1"]],
    ["concurrent %s", "pass", ["C-2"]],
    ["concurrent %s", "pass", ["C-2"]],
  ];

  it("TC-037 every registration shape reports its source title, file and jest's outcome", async () => {
    trace("FR-003-AC-4");
    const run = await runJestSuite(
      {
        ...shapeFiles,
        "src/only.test.js": `${header}
it.only("only title", () => { trace("O-1"); });
it("not run under only", () => {});
it.todo("todo title");
`,
      },
      { emit: "1", args: ["--runInBand"] },
    );
    expect(run.code, run.output).toBe(0);
    const of = (file: string) => run.cases.filter((c) => c.file === file);
    const seen = (file: string) =>
      of(file).map((c) => [c.name, c.outcome, c.trace]);
    expect(seen("src/shapes.test.js")).toEqual(shapeSymbols);
    expect(seen("src/typed.test.ts")).toEqual([
      ...shapeSymbols,
      ["typed title", "pass", ["T-1"]],
    ]);
    expect(seen("src/only.test.js")).toEqual([
      ["only title", "pass", ["O-1"]],
      ["not run under only", "skip", []],
      ["todo title", "skip", []],
    ]);
    for (const c of run.cases) expect(c.classname).toBe(c.name);
  });

  it.skipIf(!hasTool("quire"))(
    "TC-037 jest symbols equal what quire coverage --json reports",
    async () => {
      trace("FR-003-AC-4");
      const dir = project({
        "spec/.keep": "",
        "src/typed.test.ts": shapeFiles["src/typed.test.ts"],
      });
      const run = await runJest(dir, { emit: "1" });
      expect(new Set(run.cases.map((c) => `${c.file}::${c.name}`))).toEqual(
        await extractorSymbols(dir),
      );
    },
  );

  it("TC-038 a failing test keeps its ids; a retried test carries its last attempt", async () => {
    trace("FR-003-AC-5");
    const run = await suite(`
jest.retryTimes(2);
let passes = 0, fails = 0;
it("passes on retry", async () => {
  trace("R-ALWAYS");
  await sleep(1);
  if (passes++ === 0) { trace("R-FIRST"); throw new Error("again"); }
  trace("R-LAST");
});
it("never passes", () => { trace("F-" + ++fails); expect(1).toBe(2); });
it("throws first", () => { throw new Error("early"); trace("F-0"); });
`);
    expect(run.code).not.toBe(0);
    expect(byName(run)).toEqual({
      "passes on retry": ["pass", ["R-ALWAYS", "R-LAST"]],
      "never passes": ["fail", ["F-3"]],
      "throws first": ["fail", []],
    });
    expect(run.xml).toContain("early");
  });

  it("TC-052 a call by a failed or timed-out attempt is not the next attempt's", async () => {
    trace("FR-003-AC-5");
    const attempts = async (body: string) => {
      const run = await suite(`
let n = 0;
const until = async (seen) => { for (let i = 0; i < 100 && !seen(); i++) await sleep(5); };
let made = false;
const late = () => { try { trace("OLD-1"); } catch {} made = true; };
${body}`);
      expect(run.code).not.toBe(0);
      expect(run.xml).toBeUndefined();
      expect(run.output).toContain(
        'trace("OLD-1") was called after its test "retried" in a.test.js had finished',
      );
    };
    await attempts(`
jest.retryTimes(1, { retryImmediately: true });
it("retried", async () => {
  if (++n === 1) { setTimeout(late, 40); throw new Error("again"); }
  await until(() => made);
});
`);
    // The body of a timed-out attempt goes on, here in a loop of new timers.
    await attempts(`
jest.retryTimes(1);
it("other", () => { trace("OTHER"); });
it("retried", async () => {
  if (++n === 1) { await sleep(60); await sleep(20); late(); return; }
  trace("NEW-1");
  await until(() => made);
}, 50);
`);
    // Tests retried while others run, and a hook, keep their own attempt. jest
    // runs no beforeEach for a concurrent test.
    const run = await suite(`
jest.retryTimes(1, { retryImmediately: true });
beforeEach(async () => { await sleep(1); trace("HOOK"); });
for (const [t, register] of [["a", test.concurrent], ["b", test.concurrent], ["c", test]]) {
  let runs = 0;
  register("t " + t, async () => {
    const run = ++runs;
    await sleep(5);
    trace(t + "-" + run);
    await sleep(5);
    if (run === 1) throw new Error("again");
    trace(t + "-end");
  });
}
`);
    expect(run.code, run.output).toBe(0);
    expect(run.cases.map((c) => c.trace)).toEqual([
      ["a-2", "a-end"],
      ["b-2", "b-end"],
      ["HOOK", "c-2", "c-end"],
    ]);
  });

  it("TC-053 a call made after its file finished fails the run", async () => {
    trace("FR-003-AC-7");
    const files = {
      // The largest file runs first and keeps one worker busy.
      "long.test.js": `${header}it("long", () => sleep(1500));\n//${"-".repeat(2000)}\n`,
      "late.test.js": `${header}
it("leaves work", () => { void sleep(100).then(() => { try { trace("LATE-1"); } catch {} }); });
//${"-".repeat(1000)}
`,
      "next.test.js": `${header}it("next", async () => { trace("N-1"); await sleep(400); });\n`,
    };
    for (const args of [["--runInBand"], ["--maxWorkers=2"]]) {
      const run = await runJestSuite(files, { emit: "1", args });
      expect(run.code).not.toBe(0);
      expect(run.xml).toBeUndefined();
      expect(run.output).toContain(
        'trace("LATE-1") was called after its test "leaves work" in late.test.js had finished',
      );
    }
  });

  it("TC-039 interleaved concurrent tests each carry exactly their own ids", async () => {
    trace("FR-003-AC-6");
    let body = "";
    for (let t = 0; t < 8; t++) {
      body += `test.concurrent("t${t}", async () => { trace("BEFORE-${t}"); await sleep(${60 - t * 7}); trace("AFTER-${t}"); });\n`;
    }
    const run = await suite(`${body}
test.concurrent.each([30, 1])("each %s", async (n) => { await sleep(n); trace("EACH-" + n); });
test.concurrent("same", async () => { await sleep(20); trace("SAME-1"); });
test.concurrent("same", async () => { await sleep(1); trace("SAME-2"); });
it("sequential", async () => { await sleep(1); trace("SEQ"); });
`);
    expect(run.code, run.output).toBe(0);
    expect(run.cases.map((c) => [c.name, c.trace])).toEqual([
      ...Array.from({ length: 8 }, (_, t) => [
        `t${t}`,
        [`BEFORE-${t}`, `AFTER-${t}`],
      ]),
      ["each %s", ["EACH-30"]],
      ["each %s", ["EACH-1"]],
      ["same", ["SAME-1"]],
      ["same", ["SAME-2"]],
      ["sequential", ["SEQ"]],
    ]);
  });

  it("TC-040 a call whose test cannot be told fails the run, caught or not, and writes no file", async () => {
    trace("FR-003-AC-7");
    const quietly = (call: string) => `try { ${call} } catch {}`;
    const outside = await suite(`
beforeAll(() => { ${quietly(`trace("OUT-1")`)} });
it("ok", () => { trace("OK-1"); });
`);
    expect(outside.output).toContain(
      'a.test.js: trace("OUT-1") was called outside a running test. Call trace() in the test body.',
    );
    const late = await suite(`
let work;
it("early leaver", () => { work = sleep(10).then(() => { ${quietly(`trace("LATE-1")`)} }); });
it("next", async () => { await work; trace("OK-2"); });
`);
    expect(late.output).toContain(
      'trace("LATE-1") was called after its test "early leaver" in a.test.js had finished. Await the work',
    );
    const detached = await suite(`
const detached = new AsyncResource("beforeTheTests");
test.concurrent("a", async () => { await sleep(5); detached.runInAsyncScope(() => { ${quietly(`trace("LOST-1")`)} }); });
test.concurrent("b", async () => { await sleep(20); trace("OK-3"); });
`);
    expect(detached.output).toMatch(
      /trace\("LOST-1"\) was called outside the async context of any test .*"a", "b".*AsyncResource\.bind\(\)/,
    );
    for (const run of [outside, late, detached]) {
      expect(run.code).not.toBe(0);
      expect(run.xml).toBeUndefined();
    }

    const uncaught = {
      'beforeAll(() => { trace("OUT-2"); });': ["--runInBand"],
      'trace("OUT-2");': ["--runInBand"],
      // Two files and two workers, so the error crosses a process boundary.
      ' trace("OUT-2");': ["--maxWorkers=2"],
    };
    for (const [call, args] of Object.entries(uncaught)) {
      const run = await runJestSuite(
        {
          "a.test.js": `${header}${call}\nit("ok", () => {});\n`,
          "b.test.js": `it("other", () => {});\n`,
        },
        { emit: "1", args },
      );
      expect(run.code).not.toBe(0);
      expect(run.xml).toBeUndefined();
      expect(run.output).toContain(
        'ix-trace-ts: a.test.js: trace("OUT-2") was called outside',
      );
    }
  });

  it("TC-041 the reporter without the runner fails the run naming testRunner", async () => {
    trace("FR-003-AC-8");
    for (const call of ["", `trace("A-1");`]) {
      const run = await runJestSuite(
        { "a.test.js": `${header}it("one", () => { ${call} });\n` },
        { emit: "1", withoutRunner: true },
      );
      expect(run.code).not.toBe(0);
      expect(run.xml).toBeUndefined();
      expect(run.output).toContain(
        'a.test.js did not run under this package\'s runner. Set testRunner to "@agent-ix/ix-trace-ts/jest/runner"',
      );
      expect(run.output.includes('trace("A-1") has no channel')).toBe(
        call !== "",
      );
    }
  });

  it("TC-042 an each whose template cannot be recovered fails the run naming the test", async () => {
    trace("FR-003-AC-9");
    const run = await suite(`
const title = "held %s";
it(title, () => {});
it.each([1])(title, () => {});
`);
    expect(run.code).not.toBe(0);
    expect(run.output).toMatch(/cannot name test "held 1" in a\.test\.js/);
    expect(run.output).not.toContain('cannot name test "held %s"');
    expect(run.xml).toBeUndefined();
  });

  it("TC-054 a killed run leaves no result file of an earlier run", async () => {
    trace("FR-003-AC-12");
    const run = await suite(
      `it("dies", () => { process.kill(process.pid, "SIGKILL"); });\n`,
      ["--runInBand"],
    );
    expect(run.code).not.toBe(0);
    expect(run.xml).toBeUndefined();
  });

  it("TC-055 an older jest-circus runs with emission off and is refused once with it on", async () => {
    trace("FR-003-AC-13");
    const real = JSON.stringify(
      join(REPO, "node_modules/jest-circus/build/runner.js"),
    );
    for (const [version, runner] of [
      ["29.7.0", `module.exports = require(${real}).default;`],
      ["30.4.0", `module.exports = require(${real});`],
    ]) {
      const dir = makeProject({
        "a.test.js": `${header}it("one", () => { trace("A-1"); });\n`,
        "b.test.js": `${header}it("two", () => { trace("B-1"); });\n`,
        "node_modules/jest-circus/package.json": JSON.stringify({
          name: "jest-circus",
          version,
          exports: {
            "./package.json": "./package.json",
            "./runner": "./runner.js",
          },
        }),
        "node_modules/jest-circus/runner.js": runner,
      });
      projects.push(dir);
      // A copy, so that the package finds this jest-circus and not its own.
      const copy = join(dir, "node_modules/@agent-ix/ix-trace-ts");
      await exec("mkdir", ["-p", copy]);
      await exec("cp", [
        "-r",
        join(REPO, "dist"),
        join(REPO, "package.json"),
        copy,
      ]);

      const off = await runJest(dir);
      expect(off.code, off.output).toBe(0);
      const on = await runJest(dir, { emit: "1" });
      expect(on.code).not.toBe(0);
      expect(on.xml).toBeUndefined();
      const message = `ix-trace-ts: jest-circus ${version} is installed, and 30.5.0 or later is required`;
      expect(on.output.split(message)).toHaveLength(2);
      expect(on.output).not.toContain("AsyncResource");
    }
  });

  it("TC-056 the runner without the reporter fails the run naming reporters", async () => {
    trace("FR-003-AC-14");
    const files = {
      "a.test.js": `${header}it("one", () => { trace("A-1"); });\n`,
      "b.test.js": `${header}it("two", () => {});\n`,
    };
    for (const args of [["--runInBand"], ["--maxWorkers=2"]]) {
      const run = await runJestSuite(files, {
        emit: "1",
        withoutReporter: true,
        args,
      });
      expect(run.code).not.toBe(0);
      expect(run.output).toContain(
        'Add "@agent-ix/ix-trace-ts/jest/reporter" to reporters',
      );
      const off = await runJestSuite(files, { withoutReporter: true, args });
      expect(off.code, off.output).toBe(0);
    }
  });

  it.skipIf(!hasTool("quoin"))(
    "TC-043 end to end: quoin evidence record binds a passing jest run and nothing for a failing one",
    async () => {
      trace("FR-003-AC-10");
      const record = async (assertion: string) => {
        const dir = project({
          "a.test.js": `${header}it("verifies", () => { trace(["FR-001-AC", "1"].join("-")); ${assertion} });\n`,
        });
        await exec("cp", ["-r", join(REPO, "spec"), join(dir, "spec")]);
        const run = await runJest(dir, { emit: "1" });
        return { run, evidence: await recordEvidence(dir, "jest 30.5.2") };
      };
      const pass = await record("");
      expect(pass.run.cases[0].outcome).toBe("pass");
      expect(pass.evidence).toEqual({
        code: 0,
        bound: ["FR-001-AC-1"],
        warning: "",
      });
      const fail = await record("expect(1).toBe(2);");
      expect(fail.run.cases[0].outcome).toBe("fail");
      expect(fail.evidence.bound).toEqual([]);
    },
  );

  it.skipIf(!hasTool("quire"))(
    "TC-044 jest test files bind statically, with and without the import",
    async () => {
      trace("FR-003-AC-11");
      const ac = (n: number) => `FR-001-AC-${n}`;
      const dir = project({
        "spec/functional/FR-001-greeting.md": requirement(
          "FR-001",
          [1, 2, 3].map(ac),
        ),
        "src/imported.test.ts": `import { trace } from "@agent-ix/ix-trace-ts/jest";
it("imported", () => { trace("${ac(1)}"); });
`,
        "src/bare.test.ts": `declare const trace: (...ids: string[]) => void;
test.concurrent("bare", async () => { trace("${ac(2)}"); });
`,
      });
      expect(await matrixStatus(dir)).toEqual({
        [ac(1)]: "tagged",
        [ac(2)]: "tagged",
        [ac(3)]: "untagged",
      });
    },
  );
});
