// The "Submit a break" issue: the URL the playground opens, and the parser the workflow runs on the issue's body.
// The form is .github/ISSUE_TEMPLATE/submit-a-break.yml. Each file of the program is one fenced block whose info
// string names it: ```thx main.thx

export const REPO = "mcwhittemore/thixo";
export const FORM = "submit-a-break.yml";
export const GOAL_FIELD = { id: "goal", label: "Goal" };
export const PROGRAM_FIELD = { id: "program", label: "Program" };
/** Longer new-issue addresses than this are cut off by GitHub, so the program isn't prefilled. */
export const MAX_URL = 8000;
export const MAX_FILES = 50;
export const MAX_BYTES = 200_000;

export interface ProgramFile {
  name: string;
  source: string;
}

export type Parsed = { ok: true; goal: string; files: ProgramFile[] } | { ok: false; problems: string[] };

function fenceFor(source: string): string {
  const longest = Math.max(2, ...[...source.matchAll(/`+/g)].map((m) => m[0].length));
  return "`".repeat(longest + 1);
}

export function programText(files: ProgramFile[]): string {
  return files
    .map((f) => {
      const fence = fenceFor(f.source);
      return `${fence}thx ${f.name}\n${f.source.replace(/\n$/, "")}\n${fence}`;
    })
    .join("\n\n");
}

export function newIssueUrl(goal: string, files: ProgramFile[] | null): string {
  const params = new URLSearchParams({ template: FORM, title: `Break: ${goal}`, [GOAL_FIELD.id]: goal });
  if (files) params.set(PROGRAM_FIELD.id, programText(files));
  return `https://github.com/${REPO}/issues/new?${params}`;
}

/** The prefilled form, or the form with only the goal when the program is too long for an address. */
export function breakIssueUrl(goal: string, files: ProgramFile[]): { url: string; prefilled: boolean } {
  const full = newIssueUrl(goal, files);
  return full.length <= MAX_URL ? { url: full, prefilled: true } : { url: newIssueUrl(goal, null), prefilled: false };
}

/** Submitted text, quoted for a comment: one line, cut short, inside a code span so it can't mention or format. */
const quote = (s: string) => `\`${JSON.stringify(s.length > 80 ? `${s.slice(0, 80)}…` : s).replace(/`/g, "'")}\``;

const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*(\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*\.thx$/;

function section(lines: string[], label: string, next: string | undefined): string | undefined {
  const start = lines.indexOf(`### ${label}`);
  if (start < 0) return undefined;
  const end = next === undefined ? lines.length : lines.indexOf(`### ${next}`, start + 1);
  return lines.slice(start + 1, end < 0 ? lines.length : end).join("\n").trim();
}

function parseFiles(text: string, problems: string[]): ProgramFile[] {
  const files: ProgramFile[] = [];
  const lines = text.split("\n");
  let stray = false;
  for (let i = 0; i < lines.length; i++) {
    const open = /^(`{3,}|~{3,})\s*(.*)$/.exec(lines[i]);
    if (!open) {
      if (lines[i].trim() && !stray) {
        stray = true;
        problems.push(`Line ${i + 1} of the program is outside a file block. Put each file in a block that starts with \`\`\`thx <name>.thx.`);
      }
      continue;
    }
    const [, fence, info] = open;
    const name = info.split(/\s+/).find((w) => w.endsWith(".thx"));
    const closes = (l: string) => {
      const run = /^(`+|~+)$/.exec(l.trimEnd())?.[1];
      return run !== undefined && run[0] === fence[0] && run.length >= fence.length;
    };
    const close = lines.findIndex((l, j) => j > i && closes(l));
    if (close < 0) {
      problems.push(`The block that starts on line ${i + 1} of the program never closes. End it with a line of ${fence}.`);
      break;
    }
    if (!name) problems.push(`The block on line ${i + 1} of the program has no file name. Start it with ${fence}thx <name>.thx.`);
    else if (!NAME.test(name) || name.split("/").includes("..")) problems.push(`${quote(name)} isn't a file name a program can have: use letters, digits, ".", "-", "_" and "/", ending in .thx.`);
    else if (files.some((f) => f.name === name)) problems.push(`${quote(name)} appears twice.`);
    else files.push({ name, source: lines.slice(i + 1, close).join("\n") + "\n" });
    i = close;
  }
  return files;
}

/** Reads a submitted issue's body. `goals` are the ids a submission may name. */
export function parseBreakIssue(body: string, goals: string[]): Parsed {
  const lines = (body ?? "").replace(/\r\n?/g, "\n").split("\n");
  const problems: string[] = [];
  const goal = section(lines, GOAL_FIELD.label, PROGRAM_FIELD.label);
  const program = section(lines, PROGRAM_FIELD.label, undefined);
  if (goal === undefined || program === undefined) {
    return { ok: false, problems: [`The issue doesn't have the form's "${GOAL_FIELD.label}" and "${PROGRAM_FIELD.label}" sections. Open it with the Submit a break form.`] };
  }
  if (!goals.includes(goal)) problems.push(`${quote(goal)} isn't a goal. Goals: ${goals.join(", ")}.`);
  const files = program === "_No response_" ? [] : parseFiles(program, problems);
  if (files.length === 0 && problems.length === 0) problems.push("The program has no files.");
  if (files.length > MAX_FILES) problems.push(`The program has ${files.length} files; the most is ${MAX_FILES}.`);
  const bytes = files.reduce((n, f) => n + new TextEncoder().encode(f.source).length, 0);
  if (bytes > MAX_BYTES) problems.push(`The program is ${bytes} bytes; the most is ${MAX_BYTES}.`);
  return problems.length ? { ok: false, problems } : { ok: true, goal, files };
}
