// How fast @thixo/core compiles: a goal to hold while building, not a gate. Timings depend on the machine, so a slow
// CI runner can miss them with nothing wrong. `npm run test:budget` runs this file on its own, so other suites' work
// doesn't land in the timings; CI runs it on pull requests and reports it without blocking.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import type { CompileOptions, SourceFiles } from "../src/contract.js";
import { WARM_UP_FILES } from "../src/compiler/warm-up.js";
import { readProgram, testOptions } from "./fixtures/env.js";
import { bundle, SPIN } from "./helpers/bundle.js";

/** The budget, on a developer's machine. Raising a number here is a decision for the owner, not a fix. */
export const BUDGET = {
  /** A program compiled again in a process that has already compiled it. */
  warmMs: 5,
  /** A program's first compile in a fresh process, after the module has loaded (and warmed itself up). */
  coldMs: 1,
};

describe("compiling with @thixo/core", () => {
  // Each program is timed in a fresh process: the first compile there is cold. None of them is the program the module
  // compiles to warm itself up, so a cold path the warm-up misses shows up here.
  const programs: Record<string, { files: SourceFiles; options: CompileOptions }> = {
    "the readme's Spin": { files: { "main.thx": SPIN }, options: {} },
    "the orbit fixture": { files: readProgram("orbit"), options: {} },
    "the todo-list fixture, over host modules": { files: readProgram("todo-list"), options: testOptions() },
  };

  for (const [name, { files, options }] of Object.entries(programs))
    test(`compiles ${name} in under ${BUDGET.coldMs} ms cold and ${BUDGET.warmMs} ms warm`, () => {
      assert.notDeepEqual(files, WARM_UP_FILES);
      const dir = mkdtempSync(join(tmpdir(), "thixo-budget-"));
      writeFileSync(join(dir, "thixo.mjs"), bundle("esm"));
      writeFileSync(
        join(dir, "time.mjs"),
        `const t0 = performance.now();
const { compile } = await import("./thixo.mjs");
const load = performance.now() - t0;
const files = ${JSON.stringify(files)};
const options = ${JSON.stringify(options)};
let t = performance.now();
const r = compile(files, options);
const cold = performance.now() - t;
if (!r.ok) throw new Error("it does not compile: " + r.errors.map((e) => e.message).join("; "));
const runs = [];
for (let i = 0; i < 30; i++) { t = performance.now(); compile(files, options); runs.push(performance.now() - t); }
runs.sort((a, b) => a - b);
console.log(JSON.stringify({ load, cold, warm: runs[15] }));`,
      );
      const samples = [0, 1, 2].map(() => JSON.parse(execFileSync(process.execPath, [join(dir, "time.mjs")], { encoding: "utf8" })) as { load: number; cold: number; warm: number });
      const cold = Math.min(...samples.map((x) => x.cold));
      const warm = Math.min(...samples.map((x) => x.warm));
      const load = Math.min(...samples.map((x) => x.load));
      console.log(`budget, ${name}: load ${load.toFixed(1)} ms (not budgeted), cold ${cold.toFixed(2)} ms, warm ${warm.toFixed(2)} ms`);
      assert.ok(cold <= BUDGET.coldMs, `cold ${cold.toFixed(2)} ms`);
      assert.ok(warm <= BUDGET.warmMs, `warm ${warm.toFixed(2)} ms`);
    });
});
