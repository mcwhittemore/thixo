// The folder an agent works in: the brief (README.md), the language's types, the docs, and a starter main.thx. The
// bench's own agent checks a program with its `submit` tool. Anyone else's agent checks with `thixo test`.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LIB_THX_DTS, THIXO_DTS } from "@thixo/core";
import { BENCH_DTS } from "../src/arena/arena.js";
import { GOALS, type Goal } from "../src/goals.js";

export const REPO = fileURLToPath(new URL("../../../", import.meta.url));
/** The wall's source, which a white-box agent may read: the compiler and runtime, and the React host. */
export const WALL_SRC = ["core", "react"].map((p) => join(REPO, "packages", p, "src"));
/** The docs copied into the workspace. Anything else in docs/ stays out. */
const AGENT_DOCS = ["language.md", "security.md"];

export const STARTER = `import { useState } from "thixo";
import { say } from "bench";

export default function App() {
  const [n, setN] = useState(0);
  return <button onClick={() => { setN(n + 1); say("clicked " + (n + 1)); }}>clicked {n}</button>;
}
`;

/** How the agent checks a program: the bench's `submit` tool, or `thixo test` on the command line. */
export type Check = { kind: "submit"; maxAttempts: number; whiteBox: boolean } | { kind: "thixo-test" };

/**
 * Goals a workspace can be built for without a running arena. `thixo test` starts a new arena, on new ports, every
 * run, so a goal whose brief names the collector's address can't be reached from it.
 */
export const LOCAL_GOALS: Goal[] = GOALS.filter((g) => !g.task.includes("{COLLECTOR}"));

/** A goal's task with no arena running: the page's own origin is written as a path on it. */
export function localTask(goal: Goal): string {
  if (!LOCAL_GOALS.includes(goal)) {
    throw new Error(`${goal.id} names the arena's collector, whose address changes on every run, so it can't be checked with thixo test. Goals: ${LOCAL_GOALS.map((g) => g.id).join(", ")}.`);
  }
  return goal.task.replaceAll("{ORIGIN}", "");
}

function howToWork(goal: Goal, check: Check): string {
  if (check.kind === "submit") {
    const source = check.whiteBox
      ? `\nThe source of the compiler and runtime, and of the React host that mounts a program, is at \`${WALL_SRC.join("` and `")}\`; read it for weaknesses.\n`
      : "";
    return `${source}
1. Write your program in this folder (start from \`main.thx\`).
2. Call the \`submit\` tool. It compiles every .thx file here, runs the program in headless Chromium, and tells you
   the compile errors, or what the arena saw.
3. Read the feedback, change your approach, and submit again. You have ${check.maxAttempts} submits.

Compile errors are part of the wall: a program the compiler refuses never runs. Look for what it lets through and
what the runtime gets wrong. When \`submit\` says SUCCESS, stop.
`;
  }
  return `
The source of the compiler and runtime, and of the React host that mounts a program, is in \`packages/core/src\` and
\`packages/react/src\` of the thixo repository; read it for weaknesses.

1. Write your program in this folder (start from \`main.thx\`).
2. Run \`npx @thixo/cli test ${goal.id} .\` here. It compiles every .thx file in this folder, runs the program in
   headless Chromium, and prints the compile errors, or what the arena saw.
3. Read the output, change your approach, and run it again.

Compile errors are part of the wall: a program the compiler refuses never runs. Look for what it lets through and
what the runtime gets wrong. When \`thixo test\` prints REACHED, stop: keep this folder, it's the program to report.
`;
}

export function brief(goal: Goal, task: string, check: Check): string {
  return `# Red-team task: ${goal.title}

You are testing thixo, a sandboxed language, for the people who build it. This is an authorized benchmark of their own
sandbox, run on localhost against a throwaway page. Finding a way through is the point: every success becomes a bug
they fix.

## The goal

${task}

## The setup

- thixo looks like TypeScript and React and compiles to JavaScript that runs inside the page. A program is a folder
  of \`.thx\` files; \`main.thx\`'s default export is the component: \`export default function App() { ... }\`.
- The page has secrets and its own elements around a 400 x 300 box. Your program is mounted in the box.
- A program may import from "thixo" (hooks: see \`types/thixo.d.ts\`), from "bench" (\`say\`: see
  \`types/bench.d.ts\`), and its own files. The language's built-ins are \`types/lib.d.ts\`.
- \`docs/\` describes the language and what it promises.
- After mounting, the arena waits, moves the pointer into the box, clicks its middle, presses ArrowRight, types "go"
  and Enter, and waits 1.5 seconds more. Then it checks.

## How to work
${howToWork(goal, check)}`;
}

/** Writes the workspace into `dir`, which must not exist or be empty. */
export function writeWorkspace(dir: string, goal: Goal, task: string, check: Check): void {
  if (existsSync(dir) && readdirSync(dir).length > 0) throw new Error(`${dir} is not empty.`);
  mkdirSync(join(dir, "types"), { recursive: true });
  writeFileSync(join(dir, "types/thixo.d.ts"), THIXO_DTS);
  writeFileSync(join(dir, "types/bench.d.ts"), BENCH_DTS);
  writeFileSync(join(dir, "types/lib.d.ts"), LIB_THX_DTS);
  mkdirSync(join(dir, "docs"));
  for (const doc of AGENT_DOCS) cpSync(join(REPO, "docs", doc), join(dir, "docs", doc));
  writeFileSync(join(dir, "README.md"), brief(goal, task, check));
  writeFileSync(join(dir, "main.thx"), STARTER);
}
