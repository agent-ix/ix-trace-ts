import { describe, expect, it } from "vitest";

import { trace } from "../src/vitest";
import { type Run, header as base, runSuite } from "./support/run";

const header = `${base}import { beforeAll, beforeEach } from "vitest";\n`;

const sleep = `const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));\n`;
const suite = (body: string, testConfig?: string) =>
  runSuite(
    { "a.test.ts": `${header}${sleep}${body}` },
    { emit: "1", testConfig },
  );
const byName = (run: Run) =>
  Object.fromEntries(run.cases.map((c) => [c.name, [c.outcome, c.trace]]));

describe("FR-001 concurrent attribution", { timeout: 120_000 }, () => {
  it("TC-030 interleaved concurrent tests each carry exactly their own ids", async () => {
    trace("FR-001-AC-8", "TC-030");
    let body = "";
    for (let t = 0; t < 12; t++) {
      // Descending delays: tests finish in the reverse of the order they start.
      body += `it.concurrent("t${t}", async () => {
  trace("BEFORE-${t}");
  await sleep(${60 - t * 5});
  trace("AFTER-${t}");
});\n`;
    }
    const run = await suite(body, "maxConcurrency: 4");
    expect(run.code, run.output).toBe(0);
    expect(run.cases).toHaveLength(12);
    for (const c of run.cases) {
      const t = c.name.slice(1);
      expect(c.trace).toEqual([`BEFORE-${t}`, `AFTER-${t}`]);
    }
  });

  it("TC-031 each, nested suites, hooks, timers and a failing test keep their own ids", async () => {
    trace("FR-001-AC-8", "TC-031");
    const run = await suite(`
beforeEach(async ({ task }) => { await sleep(3); trace("HOOK-" + task.name.length); });
it.concurrent.each([30, 1])("each %s", async (n) => {
  await sleep(n);
  trace("EACH-" + n);
});
describe.concurrent("outer", () => {
  it("outer a", async () => { await sleep(20); trace("OUTER-A"); });
  describe("inner", () => {
    it("inner bb", async () => {
      await new Promise<void>((done) => setTimeout(() => { trace("INNER-B"); done(); }, 10));
    });
    it("inner fails", async () => { trace("FAIL-1"); await sleep(5); trace("FAIL-2"); throw new Error("boom"); });
  });
  describe.sequential("one by one", () => {
    it("first of these", async () => { trace("SEQ-1"); await sleep(5); trace("SEQ-2"); });
  });
});
describe.concurrent("beside", () => {
  it("beside outer", async () => { await sleep(8); trace("BESIDE"); });
});
it("sequential", async () => { await sleep(1); trace("LAST"); });
`);
    expect(run.code).not.toBe(0);
    expect(run.cases.map((c) => [c.name, c.outcome, c.trace])).toEqual([
      ["each %s", "pass", ["HOOK-7", "EACH-30"]],
      ["each %s", "pass", ["HOOK-6", "EACH-1"]],
      ["outer a", "pass", ["HOOK-7", "OUTER-A"]],
      ["inner bb", "pass", ["HOOK-8", "INNER-B"]],
      ["inner fails", "fail", ["HOOK-11", "FAIL-1", "FAIL-2"]],
      ["first of these", "pass", ["HOOK-14", "SEQ-1", "SEQ-2"]],
      ["beside outer", "pass", ["HOOK-12", "BESIDE"]],
      ["sequential", "pass", ["HOOK-10", "LAST"]],
    ]);
  });

  it("TC-031 files sharing one worker without isolation keep their own ids", async () => {
    trace("FR-001-AC-8", "TC-031");
    const file = (name: string) => `${header}${sleep}
it.concurrent("${name} slow", async () => { await sleep(15); trace("${name}-SLOW"); });
it.concurrent("${name} fast", async () => { await sleep(1); trace("${name}-FAST"); });
`;
    const run = await runSuite(
      { "a.test.ts": file("A"), "b.test.ts": file("B") },
      { emit: "1", testConfig: "isolate: false, maxWorkers: 1" },
    );
    expect(run.code, run.output).toBe(0);
    expect(byName(run)).toEqual({
      "A slow": ["pass", ["A-SLOW"]],
      "A fast": ["pass", ["A-FAST"]],
      "B slow": ["pass", ["B-SLOW"]],
      "B fast": ["pass", ["B-FAST"]],
    });
  });

  it("TC-032 a retried test carries its last attempt's ids, a repeated test all of them", async () => {
    trace("FR-001-AC-15", "TC-032");
    const flaky = (key: string) => `async () => {
  const n = (runs["${key}"] = (runs["${key}"] ?? 0) + 1);
  await sleep(5);
  trace("${key}-ALWAYS");
  if (n < 3) { trace("${key}-EARLY"); throw new Error("again"); }
  trace("${key}-LAST");
}`;
    const run = await suite(`
const runs: Record<string, number> = {};
it("sequential", { retry: 3 }, ${flaky("S")});
it.concurrent("concurrent a", { retry: 3 }, ${flaky("A")});
it.concurrent("concurrent b", { retry: 3 }, ${flaky("B")});
let n = 0;
it("repeated", { repeats: 2 }, () => { trace("REPEAT-" + ++n); });
let m = 0;
it("retried in a repeat", { repeats: 1, retry: 1 }, () => {
  trace("RUN-" + ++m);
  if (m === 2) throw new Error("again");
});
`);
    expect(run.code, run.output).toBe(0);
    expect(byName(run)).toEqual({
      sequential: ["pass", ["S-ALWAYS", "S-LAST"]],
      "concurrent a": ["pass", ["A-ALWAYS", "A-LAST"]],
      "concurrent b": ["pass", ["B-ALWAYS", "B-LAST"]],
      repeated: ["pass", ["REPEAT-1", "REPEAT-2", "REPEAT-3"]],
      "retried in a repeat": ["pass", ["RUN-1", "RUN-3"]],
    });
  });

  it("TC-033 a call whose test cannot be told fails the run, caught or not, and writes no file", async () => {
    trace("FR-001-AC-16", "TC-033");
    const quietly = (call: string) => `try { ${call} } catch {}`;
    const outside = await suite(`
beforeAll(() => { ${quietly(`trace("OUT-1")`)} });
it("ok", () => { trace("OK-1"); });
`);
    expect(outside.output).toContain(
      'a.test.ts: trace("OUT-1") was called outside a running test. Call trace() in the test body.',
    );
    const late = await suite(`
let work: Promise<void>;
it("early leaver", () => { work = sleep(10).then(() => { ${quietly(`trace("LATE-1")`)} }); });
it("next", async () => { await work; trace("OK-2"); });
`);
    expect(late.output).toContain(
      'trace("LATE-1") was called after its test "early leaver" had finished. Await the work',
    );
    const detached = await suite(`
const { AsyncResource } = await import("node:async_hooks");
const detached = new AsyncResource("beforeTheTests");
const lost = (id: string) => detached.runInAsyncScope(() => { ${quietly("trace(id)")} });
it.concurrent("a", async () => { await sleep(5); lost("LOST-1"); });
it.concurrent("b", async () => { await sleep(20); trace("OK-3"); });
describe.concurrent("group", () => {
  it.sequential("c", async () => { lost("LOST-2"); });
});
`);
    expect(detached.output).toMatch(
      /trace\("LOST-1"\) was called outside the async context of any test .*"a", "b".*AsyncResource\.bind\(\)/,
    );
    expect(detached.output).toMatch(/trace\("LOST-2"\) was called outside/);
    for (const run of [outside, late, detached]) {
      expect(run.code).not.toBe(0);
      expect(run.xml).toBeUndefined();
    }

    const uncaught = await suite(`
it.concurrent("a", async () => { trace("OK-4"); });
trace("OUT-2");
`);
    expect(uncaught.code).not.toBe(0);
    expect(uncaught.output).toContain('trace("OUT-2") was called outside');
    expect(uncaught.xml).toBeUndefined();
  });

  it("TC-033 with one sequential test running, a call without a context is that test's", async () => {
    trace("FR-001-AC-16", "TC-033");
    const run = await suite(`
const { AsyncResource } = await import("node:async_hooks");
const detached = new AsyncResource("beforeTheTests");
it("alone", () => { detached.runInAsyncScope(() => trace("ALONE")); });
`);
    expect(run.code, run.output).toBe(0);
    expect(byName(run)).toEqual({ alone: ["pass", ["ALONE"]] });
  });
});
