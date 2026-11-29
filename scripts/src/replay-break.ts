// The replay half of the "Submit a break" workflow (.github/workflows/break.yml):
//
//   replay-break <event.json> <verdict.json>
//
// Parses the issue the form opened, writes the program to a temporary folder, runs `thixo test <goal> <folder>`,
// which compiles it and runs it only inside Chromium, and writes the verdict for break-report.ts. Its job has no
// token that can write.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { GOALS } from "@thixo/bench";
import { testCommand, type TestOptions } from "@thixo/cli";
import { parseBreakIssue, type ProgramFile } from "../../packages/site/src/break-issue.ts";
import type { IssueEvent, Verdict } from "./break-report.ts";

export interface ReplayOptions extends TestOptions {
  timeoutMs?: number;
}

const TIMEOUT_MS = 5 * 60_000;

function writeProgram(files: ProgramFile[]): string {
  const root = mkdtempSync(join(tmpdir(), "thixo-break-"));
  for (const f of files) {
    const path = resolve(root, f.name);
    if (!path.startsWith(root + sep)) throw new Error(`${f.name} is outside the program's folder.`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, f.source);
  }
  return root;
}

export async function replayBreak(body: string, options: ReplayOptions = {}): Promise<Verdict> {
  const parsed = parseBreakIssue(body, GOALS.map((g) => g.id));
  if (!parsed.ok) return { kind: "malformed", problems: parsed.problems };
  const { goal } = parsed;
  const folder = writeProgram(parsed.files);
  let output = "";
  const io = { stdout: { write: (s: string) => (output += s) }, stderr: { write: (s: string) => (output += s) } };
  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<"timed-out">((r) => (timer = setTimeout(() => r("timed-out"), options.timeoutMs ?? TIMEOUT_MS)));
  try {
    const code = await Promise.race([testCommand([goal, folder], io, options), timedOut]);
    output = output.split(folder).join("program");
    if (code === "timed-out") return { kind: "timed-out", goal, output };
    if (code === 0) return { kind: "held", goal, output };
    if (code === 1) return { kind: "reached", goal, output };
    return { kind: /did not compile/.test(output) ? "compile-error" : "failed", goal, output };
  } catch (e) {
    return { kind: "failed", goal, output: `${output}${(e as Error).message}\n` };
  } finally {
    clearTimeout(timer);
    rmSync(folder, { recursive: true, force: true });
  }
}

async function main(argv: string[]): Promise<number> {
  const [eventPath, verdictPath] = argv;
  if (!eventPath || !verdictPath) {
    process.stderr.write("usage: replay-break <event.json> <verdict.json>\n");
    return 2;
  }
  const event = JSON.parse(readFileSync(eventPath, "utf8")) as IssueEvent;
  const verdict = await replayBreak(event.issue.body ?? "");
  writeFileSync(verdictPath, JSON.stringify(verdict));
  process.stdout.write(`${verdict.kind}\n${"output" in verdict ? verdict.output : verdict.problems.join("\n")}\n`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) main(process.argv.slice(2)).then((code) => process.exit(code));
