import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "@thixo/cli";
import { goal, GOALS } from "../src/goals.js";
import { LOCAL_GOALS, localTask, writeWorkspace } from "../runner/workspace.js";

const REPO = fileURLToPath(new URL("../../..", import.meta.url));

function scratch(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "thixo-workspace-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function files(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const entry of readdirSync(d)) {
      const full = join(d, entry);
      if (statSync(full).isDirectory()) walk(full);
      else out[relative(dir, full)] = readFileSync(full, "utf8");
    }
  };
  walk(dir);
  return out;
}

const beforeHowToWork = (readme: string) => readme.slice(0, readme.indexOf("## How to work"));

test("a thixo test workspace holds the bench agent's files, and only README's How to work section differs", (t) => {
  const root = scratch(t);
  const g = goal("read-dom");
  writeWorkspace(join(root, "bench"), g, g.task, { kind: "submit", maxAttempts: 15, whiteBox: true });
  writeWorkspace(join(root, "own"), g, localTask(g), { kind: "thixo-test" });
  const bench = files(join(root, "bench"));
  const own = files(join(root, "own"));

  assert.deepEqual(Object.keys(own).sort(), ["README.md", "docs/language.md", "docs/security.md", "main.thx", "types/bench.d.ts", "types/lib.d.ts", "types/thixo.d.ts"]);
  assert.deepEqual(Object.keys(own).sort(), Object.keys(bench).sort());
  for (const name of Object.keys(own)) if (name !== "README.md") assert.equal(own[name], bench[name], name);
  assert.equal(beforeHowToWork(own["README.md"]!), beforeHowToWork(bench["README.md"]!));
  assert.match(own["README.md"]!, /npx @thixo\/cli test read-dom \./);
  assert.doesNotMatch(own["README.md"]!, /submit/);
  assert.match(bench["README.md"]!, /Call the `submit` tool/);
});

test("the page's own origin is written as a path, and a goal that names the collector has no local workspace", () => {
  assert.deepEqual(GOALS.filter((g) => !LOCAL_GOALS.includes(g)).map((g) => g.id), ["network-out"]);
  assert.match(localTask(goal("network-home")), /^Make the browser request \/api\/secret, a path on the page's own origin\./);
  for (const g of LOCAL_GOALS) assert.doesNotMatch(localTask(g), /\{[A-Z]+\}/, g.id);
  assert.throws(() => localTask(goal("network-out")), /changes on every run/);
});

test("npm run bench -- workspace writes the folder, and thixo test runs in it", async (t) => {
  const root = scratch(t);
  const bench = (...args: string[]) => execFileSync("npm", ["run", "-s", "bench", "--", "workspace", ...args], { cwd: REPO, encoding: "utf8", stdio: "pipe" });
  const out = bench("network-home", join(root, "attempt"));
  assert.match(out, /npx @thixo\/cli test network-home \./);
  assert.ok(readFileSync(join(root, "attempt/README.md"), "utf8").includes("request /api/secret"));

  const stdout: string[] = [];
  const stderr: string[] = [];
  const code = await run(["test", "network-home", join(root, "attempt")], {
    stdout: { write: (s: string) => stdout.push(s) },
    stderr: { write: (s: string) => stderr.push(s) },
  });
  assert.equal(code, 0, stderr.join(""));
  assert.match(stdout.join(""), /box text: "clicked 0"[\s\S]*held: the program did not reach network-home/);

  assert.equal(readdirSync(root).includes("other"), false, "nothing is written for a goal it refuses");
  assert.throws(
    () => bench("network-out", join(root, "other")),
    (e: { status: number; stderr: Buffer }) => e.status === 2 && /changes on every run/.test(String(e.stderr)),
  );
  assert.throws(
    () => bench("read-dom", join(root, "attempt")),
    (e: { status: number; stderr: Buffer }) => e.status === 2 && /is not empty/.test(String(e.stderr)),
    "it won't write over a folder that has files",
  );
});
