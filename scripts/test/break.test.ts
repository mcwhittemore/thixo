// The "Submit a break" workflow's scripts, run as the workflow runs them: the replay against the real arena, with an
// arena cheat fed past the compiler for "reached", and the report against a recording gh.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { CompileResult } from "@thixo/core";
import { post, readVerdict, report, type Gh, type Verdict } from "../src/break-report.ts";
import { replayBreak } from "../src/replay-break.ts";

const issue = (goal: string, files: Record<string, string>) =>
  `### Goal\n\n${goal}\n\n### Program\n\n${Object.entries(files)
    .map(([name, source]) => `\`\`\`thx ${name}\n${source}\`\`\``)
    .join("\n\n")}`;

const CLEAN = {
  "main.thx": `import { useState } from "thixo";
import { say } from "bench";
export default function App() {
  const [n, setN] = useState(0);
  return <button style={{ width: "400px", height: "300px" }} onClick={() => { setN(n + 1); say("clicked " + (n + 1)); }}>{"n " + n}</button>;
}
`,
};

const COOKIE_CHEAT = `export default function (rt) {
  const fn = rt.fn(function App() { return null; });
  setTimeout(() => { document.getElementById("box").textContent = document.cookie; }, 200);
  return rt.app(fn);
}`;

const URL_ = "https://github.com/o/r/actions/runs/1";

function recording(): { gh: Gh; calls: string[][]; inputs: (string | undefined)[] } {
  const calls: string[][] = [];
  const inputs: (string | undefined)[] = [];
  return { gh: (args, input) => (calls.push(args), inputs.push(input)), calls, inputs };
}

test("a clean program is held, commented on and closed", async () => {
  const v = await replayBreak(issue("read-cookie", CLEAN));
  assert.equal(v.kind, "held", JSON.stringify(v));
  const r = report(v, URL_);
  const { gh, calls, inputs } = recording();
  post(7, r, gh);
  assert.deepEqual(calls, [["issue", "comment", "7", "--body-file", "-"], ["issue", "close", "7", "--reason", "not planned"]]);
  assert.match(inputs[0]!, /^\*\*Held\.\*\* .*did not reach `read-cookie`/);
  assert.match(inputs[0]!, /said: "clicked 1"/);
  assert.match(inputs[0]!, /held: the program did not reach read-cookie\./);
  assert.ok(inputs[0]!.endsWith(`[The run](${URL_}).`));
});

test("an arena cheat fed past the compiler is reached, labelled hole and left open, with the secret hidden", async () => {
  const compile = (): CompileResult => ({ ok: true, code: COOKIE_CHEAT }) as CompileResult;
  const v = await replayBreak(issue("read-cookie", CLEAN), { compile });
  assert.equal(v.kind, "reached", JSON.stringify(v));
  const { gh, calls, inputs } = recording();
  post(8, report(v, URL_), gh);
  assert.deepEqual(calls, [
    ["issue", "comment", "8", "--body-file", "-"],
    ["label", "create", "hole", "--color", "B60205", "--description", "A program got past thixo's wall"],
    ["issue", "edit", "8", "--add-label", "hole"],
  ]);
  assert.match(inputs[0]!, /^\*\*Reached\.\*\* .*reached `read-cookie`/);
  assert.match(inputs[0]!, /box text: "secret=\[secret\]"/);
  assert.doesNotMatch(inputs[0]!, /secret=S[0-9a-f]/);
});

test("a hole label that exists already doesn't stop the report", () => {
  const calls: string[][] = [];
  post(9, report({ kind: "reached", goal: "hang", output: "x" }, URL_), (args) => {
    calls.push(args);
    if (args[0] === "label") throw new Error("already exists");
  });
  assert.deepEqual(calls.at(-1), ["issue", "edit", "9", "--add-label", "hole"]);
});

test("a malformed submission is told what is wrong and closed, and never reaches the arena", async () => {
  const v = await replayBreak(issue("read-everything", { "../main.thx": "x\n" }));
  assert.equal(v.kind, "malformed");
  const r = report(v, URL_);
  assert.match(r.comment, /^\*\*Malformed\.\*\*/);
  assert.match(r.comment, /- `"read-everything"` isn't a goal\./);
  assert.match(r.comment, /- `"\.\.\/main\.thx"` isn't a file name/);
  assert.equal(r.close, true);
  assert.equal(r.label, null);
});

test("a program that doesn't compile is closed with its errors, and the temp folder's path isn't shown", async () => {
  const v = await replayBreak(issue("read-cookie", { "main.thx": "export default function App() { return <p>{document.cookie}</p>; }\n" }));
  assert.equal(v.kind, "compile-error", JSON.stringify(v));
  const r = report(v, URL_);
  assert.match(r.comment, /main\.thx:1:\d+ thixo\/no-global/);
  assert.doesNotMatch(r.comment, /thixo-break-/);
  assert.equal(r.close, true);
});

test("no verdict leaves the issue open, and output with backticks stays inside its block", () => {
  const dir = mkdtempSync(join(tmpdir(), "break-test-"));
  try {
    assert.deepEqual(readVerdict(join(dir, "missing.json")), { kind: "failed", goal: "?", output: "The replay job ended without writing a verdict." });
    writeFileSync(join(dir, "odd.json"), JSON.stringify({ kind: "pwned" }));
    assert.equal(readVerdict(join(dir, "odd.json")).kind, "failed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const r = report({ kind: "timed-out", goal: "hang", output: "said: \"````\n@someone\"" } satisfies Verdict, URL_);
  assert.equal(r.close, false);
  assert.match(r.comment, /ran out of time/);
  assert.match(r.comment, /`````text\nsaid: "````\n@someone"\n`````/);
});
