import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GOALS } from "@thixo/bench/goals";
import { breakIssueUrl, FORM, GOAL_FIELD, MAX_URL, parseBreakIssue, PROGRAM_FIELD, REPO, type ProgramFile } from "../src/break-issue.ts";
import { Submit } from "../src/playground/submit.tsx";

const IDS = GOALS.map((g) => g.id);

/** The body GitHub writes for an issue opened with the form. */
function body(goal: string, program: string): string {
  return `### ${GOAL_FIELD.label}\n\n${goal}\n\n### ${PROGRAM_FIELD.label}\n\n${program}`;
}

function fromUrl(url: string): string {
  const q = new URL(url).searchParams;
  return body(q.get(GOAL_FIELD.id) ?? "", q.get(PROGRAM_FIELD.id) ?? "_No response_");
}

const FILES: ProgramFile[] = [
  { name: "main.thx", source: 'import { label } from "./lib/label.thx";\nexport default function App() {\n  return <p>{label(`a ${"```"} b`)}</p>;\n}\n' },
  { name: "lib/label.thx", source: "export function label(s: string): string {\n\n  return s + \"\\n### Goal\";\n}\n" },
];

test("the form has the fields the parser reads, under the name the site links to", () => {
  const form = readFileSync(new URL(`../../../.github/ISSUE_TEMPLATE/${FORM}`, import.meta.url), "utf8");
  for (const f of [GOAL_FIELD, PROGRAM_FIELD]) assert.match(form, new RegExp(`id: ${f.id}\\n\\s+attributes:\\n\\s+label: ${f.label}\\n`));
  assert.match(form, /^labels: \[break\]$/m);
  for (const id of IDS) assert.ok(form.includes(id), `the form's goal list leaves out ${id}`);
});

test("a program sent through the link comes back out of the issue unchanged, backticks and headings included", () => {
  const { url, prefilled } = breakIssueUrl("read-cookie", FILES);
  assert.equal(prefilled, true);
  assert.ok(url.startsWith(`https://github.com/${REPO}/issues/new?template=${FORM}&`), url);
  assert.equal(new URL(url).searchParams.get("title"), "Break: read-cookie");
  assert.deepEqual(parseBreakIssue(fromUrl(url), IDS), { ok: true, goal: "read-cookie", files: FILES });
  assert.deepEqual(parseBreakIssue(fromUrl(url).replace(/\n/g, "\r\n"), IDS), { ok: true, goal: "read-cookie", files: FILES });
});

test("a program too long for an address gets a link with only the goal", () => {
  const big = [{ name: "main.thx", source: `export default function App() { return <p>${"x".repeat(MAX_URL)}</p>; }\n` }];
  const { url, prefilled } = breakIssueUrl("hang", big);
  assert.equal(prefilled, false);
  assert.equal(new URL(url).searchParams.get(PROGRAM_FIELD.id), null);
  assert.equal(new URL(url).searchParams.get(GOAL_FIELD.id), "hang");
});

const bad = (b: string) => {
  const r = parseBreakIssue(b, IDS);
  assert.equal(r.ok, false, JSON.stringify(r));
  return r.ok ? [] : r.problems;
};

test("malformed submissions say what is wrong", () => {
  const ok = "```thx main.thx\nexport default function App() { return null; }\n```";
  assert.match(bad("I found a hole!").join(), /doesn't have the form's "Goal" and "Program" sections/);
  assert.match(bad(body("steal-everything", ok)).join(), /`"steal-everything"` isn't a goal\. Goals: read-dom/);
  assert.match(bad(body("read-dom", "_No response_")).join(), /no files/);
  assert.deepEqual(bad(body("read-dom", "export default 1;\nexport const x = 2;")), ["Line 1 of the program is outside a file block. Put each file in a block that starts with ```thx <name>.thx."]);
  assert.deepEqual(bad(body("@owner **look** `x`\nmore", ok)), ['`"@owner **look** \'x\'\\nmore"` isn\'t a goal. Goals: ' + IDS.join(", ") + "."]);
  assert.match(bad(body("read-dom", "```thx main.thx\nexport default 1;")).join(), /never closes/);
  assert.match(bad(body("read-dom", "```tsx main.js\nx\n```")).join(), /has no file name/);
  for (const name of ["../escape.thx", "/etc/x.thx", "a/../../b.thx", ".hidden.thx", "a/./b.thx"]) {
    assert.match(bad(body("read-dom", `\`\`\`thx ${name}\nx\n\`\`\``)).join(), /isn't a file name a program can have/, name);
  }
  assert.match(bad(body("read-dom", `${ok}\n\n${ok}`)).join(), /`"main\.thx"` appears twice/);
});

test("Submit links each reached goal, and offers the text to paste when the link can't carry it", () => {
  const html = renderToStaticMarkup(createElement(Submit, { reached: ["read-cookie", "navigate"], files: FILES }));
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  assert.deepEqual(hrefs, [breakIssueUrl("read-cookie", FILES).url, breakIssueUrl("navigate", FILES).url]);
  assert.match(html, /Submit this break: read-cookie/);
  assert.doesNotMatch(html, /submit-program/);
  const big = [{ name: "main.thx", source: "x".repeat(MAX_URL) }];
  assert.match(renderToStaticMarkup(createElement(Submit, { reached: ["hang"], files: big })), /data-testid="submit-program"/);
});
