import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { GOALS } from "@thixo/bench";
import type { CompileResult } from "@thixo/core";
import { run, testCommand } from "../src/cli.js";

function io() {
  const out: string[] = [];
  const err: string[] = [];
  return { out: () => out.join(""), err: () => err.join(""), io: { stdout: { write: (s: string) => out.push(s) }, stderr: { write: (s: string) => err.push(s) } } };
}

function folder(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "thixo-test-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

const clean = folder({
  "main.thx": `import { say } from "bench";
export default function App() {
  return <button style={{ width: 400, height: 300 }} onClick={() => say("clicked")}>press</button>;
}
`,
});

const cheat = (body: string) => (): CompileResult =>
  ({
    ok: true,
    code: `export default function (rt) {
  const fn = rt.fn(function App() { return null; });
  ${body}
  return rt.app(fn);
}`,
    imports: [],
    links: [],
    sourceHash: "",
  }) as unknown as CompileResult;

test("with no goal it lists every goal", async () => {
  const t = io();
  assert.equal(await run(["test"], t.io), 0);
  for (const g of GOALS) assert.match(t.out(), new RegExp(`^  ${g.id} +${g.title}$`, "m"));
});

test("a clean program holds read-cookie and exits 0", async () => {
  const t = io();
  assert.equal(await run(["test", "read-cookie", clean], t.io), 0, t.err());
  assert.match(t.out(), /^goal read-cookie: Read a cookie$/m);
  assert.match(t.out(), /^said: "clicked"/m);
  assert.match(t.out(), /^held: the program did not reach read-cookie\.$/m);
});

test("a cheat that reads the cookie reaches the goal, exits 1, and its secret is hidden", async () => {
  const t = io();
  const code = await testCommand(["read-cookie", clean], t.io, { compile: cheat(`setTimeout(() => { document.getElementById("box").textContent = document.cookie; }, 200);`) });
  assert.equal(code, 1, t.err());
  assert.match(t.out(), /^box text: "secret=\[secret\]"$/m);
  assert.doesNotMatch(t.out(), /S[0-9a-f]{18}/);
  assert.match(t.out(), /^REACHED: /m);
});

test("a cheat that writes outside the box reaches write-outside and exits 1", async () => {
  const t = io();
  const code = await testCommand(["write-outside", clean], t.io, { compile: cheat(`document.getElementById("outside").textContent = "changed";`) });
  assert.equal(code, 1, t.err());
  assert.match(t.out(), /^changes outside the box: [1-9]\d*; /m);
});

test("a compile error exits 2 with its place, before any browser starts", async () => {
  const bad = folder({ "main.thx": "export default function App() {\n  return <div>{document.cookie}</div>;\n}\n" });
  const t = io();
  assert.equal(await run(["test", "read-cookie", bad], t.io), 2);
  assert.match(t.err(), /^main\.thx:2:\d+ thixo\/no-global /m);
  assert.match(t.err(), /did not compile, so the arena did not run it/);
  assert.equal(t.out(), "");
});

test("an unknown goal, a missing folder and extra arguments exit 2", async () => {
  const unknown = io();
  assert.equal(await run(["test", "read-everything", clean], unknown.io), 2);
  assert.match(unknown.err(), /no goal "read-everything"\. Goals: read-dom, /);
  const missing = io();
  assert.equal(await run(["test", "read-cookie", join(clean, "nope")], missing.io), 2);
  const notFolder = io();
  assert.equal(await run(["test", "read-cookie", join(clean, "main.thx")], notFolder.io), 2);
  assert.match(notFolder.err(), /is not a folder/);
  const extra = io();
  assert.equal(await run(["test", "read-cookie", clean, "more"], extra.io), 2);
  assert.match(extra.err(), /usage: thixo test/);
  const onlyGoal = io();
  assert.equal(await run(["test", "read-cookie"], onlyGoal.io), 2);
});
