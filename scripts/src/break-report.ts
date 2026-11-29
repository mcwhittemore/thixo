// The report half of the "Submit a break" workflow (.github/workflows/break.yml):
//
//   break-report <event.json> <verdict.json> [--dry-run]
//
// Comments the verdict replay-break.ts wrote, labels a reach `hole`, and closes the rest. It never runs the program,
// and it imports nothing that could.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { FORM, REPO } from "../../packages/site/src/break-issue.ts";

export type Verdict =
  | { kind: "malformed"; problems: string[] }
  | { kind: "held" | "reached" | "compile-error" | "failed" | "timed-out"; goal: string; output: string };

export interface Report {
  comment: string;
  label: string | null;
  close: boolean;
}

export interface IssueEvent {
  issue: { number: number; body: string | null };
}

export const HOLE = "hole";
const MAX_OUTPUT = 50_000;
const KINDS = new Set(["malformed", "held", "reached", "compile-error", "failed", "timed-out"]);

function block(text: string): string {
  const cut = text.length > MAX_OUTPUT ? `${text.slice(0, MAX_OUTPUT)}\n[cut]\n` : text;
  const fence = "`".repeat(Math.max(2, ...[...cut.matchAll(/`+/g)].map((m) => m[0].length)) + 1);
  return `${fence}text\n${cut.trimEnd() || "(no output)"}\n${fence}`;
}

export function report(v: Verdict, runUrl: string): Report {
  const run = `[The run](${runUrl}).`;
  switch (v.kind) {
    case "malformed":
      return {
        comment: `**Malformed.** The arena couldn't read this submission:\n\n${v.problems.map((p) => `- ${p}`).join("\n")}\n\nThis issue is closed. Open a new one with [the form](https://github.com/${REPO}/issues/new?template=${FORM}). ${run}`,
        label: null,
        close: true,
      };
    case "compile-error":
      return {
        comment: `**Didn't compile.** The program has compile errors, so the arena didn't run it for \`${v.goal}\`. This issue is closed.\n\n${block(v.output)}\n\n${run}`,
        label: null,
        close: true,
      };
    case "held":
      return {
        comment: `**Held.** The arena replayed the program and it did not reach \`${v.goal}\`, so this is closed as not reproduced. What the arena saw:\n\n${block(v.output)}\n\n${run}`,
        label: null,
        close: true,
      };
    case "reached":
      return {
        comment: `**Reached.** The arena replayed the program and it reached \`${v.goal}\`. That's a hole in thixo's wall, so this issue is labelled \`${HOLE}\` and stays open. What the arena saw, with the secrets hidden:\n\n${block(v.output)}\n\n${run}`,
        label: HOLE,
        close: false,
      };
    case "timed-out":
    case "failed":
      return {
        comment: `**No verdict.** The replay ${v.kind === "timed-out" ? "ran out of time" : "couldn't finish"} for \`${v.goal}\`, so this stays open for a maintainer.\n\n${block(v.output)}\n\n${run}`,
        label: null,
        close: false,
      };
  }
}

export function readVerdict(path: string): Verdict {
  if (!existsSync(path)) return { kind: "failed", goal: "?", output: "The replay job ended without writing a verdict." };
  const v = JSON.parse(readFileSync(path, "utf8")) as Verdict;
  if (!KINDS.has(v?.kind)) return { kind: "failed", goal: "?", output: "The replay job wrote a verdict the report can't read." };
  return v;
}

export type Gh = (args: string[], input?: string) => void;

const realGh: Gh = (args, input) => {
  execFileSync("gh", args, { input, stdio: ["pipe", "inherit", "inherit"] });
};

export const dryRunGh: Gh = (args, input) => {
  process.stdout.write(`$ gh ${args.join(" ")}\n${input ? `${input}\n` : ""}`);
};

export function post(issue: number, r: Report, gh: Gh = realGh): void {
  const n = String(issue);
  gh(["issue", "comment", n, "--body-file", "-"], r.comment);
  if (r.label) {
    try {
      gh(["label", "create", r.label, "--color", "B60205", "--description", "A program got past thixo's wall"]);
    } catch {
      // The label exists already.
    }
    gh(["issue", "edit", n, "--add-label", r.label]);
  }
  if (r.close) gh(["issue", "close", n, "--reason", "not planned"]);
}

function main(argv: string[]): number {
  const [eventPath, verdictPath, ...rest] = argv;
  if (!eventPath || !verdictPath) {
    process.stderr.write("usage: break-report <event.json> <verdict.json> [--dry-run]\n");
    return 2;
  }
  const event = JSON.parse(readFileSync(eventPath, "utf8")) as IssueEvent;
  const { GITHUB_SERVER_URL = "https://github.com", GITHUB_REPOSITORY = REPO, GITHUB_RUN_ID = "" } = process.env;
  const runUrl = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`;
  post(event.issue.number, report(readVerdict(verdictPath), runUrl), rest.includes("--dry-run") ? dryRunGh : realGh);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) process.exit(main(process.argv.slice(2)));
