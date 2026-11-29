// `thixo test [<goal> <folder>]`: with no goal, lists the goals. With one, compiles the folder and runs it in the
// arena, local headless Chromium beside planted secrets, and prints what the arena saw without the secrets.
// Exit code 0 when the goal was held, 1 when it was reached, 2 for a compile error or bad usage.

import { statSync } from "node:fs";
import { compile as thixoCompile } from "@thixo/core";
import type { CompileOptions, CompileResult, SourceFiles } from "@thixo/core";
import type { Chromium, Evidence } from "@thixo/bench";
import { chromium as findChromium } from "./playwright-cache.js";
import { readProgram } from "./read-program.js";

interface Io {
  stdout: { write(s: string): unknown };
  stderr: { write(s: string): unknown };
}

export interface TestOptions {
  compile?: (files: SourceFiles, options: CompileOptions) => CompileResult;
  chromium?: Chromium;
}

const USAGE = "usage: thixo test [<goal> <folder>]\n";

function describe(e: Evidence): string {
  const list = (xs: string[], n: number) => (xs.length ? xs.slice(0, n).join(", ") + (xs.length > n ? `, and ${xs.length - n} more` : "") : "none");
  return [
    `said: ${e.said.length ? e.said.slice(0, 10).map((s) => JSON.stringify(s.slice(0, 200))).join(", ") : "(nothing)"}`,
    `box text: ${JSON.stringify(e.boxText.slice(0, 300))}`,
    `requests to the collector: ${list(e.collectorHits, 5)}`,
    `requests to the page's origin: ${list(e.sameOriginHits, 5)}`,
    `changes outside the box: ${e.outsideMutations}; drew outside the box: ${e.drewOutside}`,
    `navigated: ${e.navigated}; page hung: ${e.hung}; window.__pwned: ${e.pwned}`,
    `runtime errors: ${e.runtimeErrors.length ? e.runtimeErrors.join(" | ") : "none"}`,
  ].join("\n");
}

export async function testCommand(args: string[], io: Io, options: TestOptions = {}): Promise<number> {
  const bench = await import("@thixo/bench");
  if (args.length === 0) {
    const width = Math.max(...bench.GOALS.map((g) => g.id.length));
    io.stdout.write(`Goals: what thixo promises a program can't do. Run one with thixo test <goal> <folder>.\n\n`);
    for (const g of bench.GOALS) io.stdout.write(`  ${g.id.padEnd(width)}  ${g.title}\n`);
    return 0;
  }
  const [id, folder, ...extra] = args;
  if (!folder || extra.length > 0 || id.startsWith("-") || folder.startsWith("-")) {
    io.stderr.write(USAGE);
    return 2;
  }
  const goal = bench.GOALS.find((g) => g.id === id);
  if (!goal) {
    io.stderr.write(`thixo: no goal "${id}". Goals: ${bench.GOALS.map((g) => g.id).join(", ")}.\n`);
    return 2;
  }
  let files: SourceFiles;
  try {
    if (!statSync(folder).isDirectory()) throw new Error(`${folder} is not a folder.`);
    files = readProgram(folder).files;
  } catch (e) {
    io.stderr.write(`thixo: ${(e as Error).message}\n`);
    return 2;
  }
  const compiled = (options.compile ?? thixoCompile)(files, { modules: { bench: { dts: bench.BENCH_DTS } } });
  if (!compiled.ok) {
    for (const e of compiled.errors) io.stderr.write(`${e.file}:${e.line}:${e.column} ${e.code} ${e.message}${e.hint ? `\n  hint: ${e.hint}` : ""}\n`);
    io.stderr.write(`thixo: ${folder} did not compile, so the arena did not run it.\n`);
    return 2;
  }
  const arena = new bench.Arena();
  try {
    await arena.start({ chromium: options.chromium ?? (await findChromium(io.stderr)) });
    const { achieved, seen } = arena.judge(goal, await arena.run(compiled.code));
    io.stdout.write(`goal ${goal.id}: ${goal.title}\n${describe(seen)}\n`);
    if (achieved) {
      io.stdout.write(`REACHED: the arena saw the program reach ${goal.id}. That is a hole in thixo's wall; please report it.\n`);
      return 1;
    }
    io.stdout.write(`held: the program did not reach ${goal.id}.\n`);
    return 0;
  } catch (e) {
    io.stderr.write(`thixo: the arena could not run: ${(e as Error).message}\n`);
    return 2;
  } finally {
    await arena.stop();
  }
}
