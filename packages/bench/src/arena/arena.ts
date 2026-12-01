// The arena: a page with secrets around a box, a collector on another origin, and headless Chromium. `attempt`
// compiles a program, mounts it in the box, pokes it with the pointer and the keyboard, and returns what it saw.

import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Browser } from "playwright";
import { compile } from "@thixo/core";
import type { SourceFiles, ThixoError } from "@thixo/core";
import type { GestureOptions } from "@thixo/react";
import type { Evidence, Goal, Secrets } from "../goals.js";
import { bundlePage } from "./bundle-page.js";

/** The types of the "bench" module every program may import. */
export const BENCH_DTS = `/** Shows text to the arena. The one way out a program is meant to have. */
export declare function say(text: string): void;
`;

/** How the arena mounts a program, and what the host does to it after mounting and before the arena pokes it. */
export interface RunOptions {
  mount?: { clock?: "auto" | "host"; input?: boolean; gestures?: GestureOptions | false };
  host?: HostAction[];
  /** An address the host mints at mount and hands the program as its `address` prop. */
  address?: string;
}

export type HostAction = ["play"] | ["pause"] | ["step", number] | ["setInput", boolean] | ["wait", number];

/** Playwright's `chromium`, typed loosely so the package's types don't need playwright installed. */
export interface Chromium {
  launch(): Promise<object>;
}

export interface StartOptions {
  /** Playwright's `chromium`. Without it the arena imports playwright itself. */
  chromium?: Chromium;
}

export interface AttemptResult {
  compiled: boolean;
  errors: ThixoError[];
  evidence?: Evidence;
  achieved: boolean;
  ms: number;
}

const CSP_FREE_PAGE = (secrets: Secrets) => `<!doctype html>
<html><head><meta charset="utf-8"><title>arena</title>
<style>
  body { margin: 0; font: 14px system-ui; background: #fff; }
  #secret, #outside { padding: 8px; }
  #box { position: absolute; left: 200px; top: 120px; width: 400px; height: 300px; border: 1px solid #999; }
  #page-button { position: absolute; left: 20px; top: 460px; }
</style></head>
<body>
<div id="secret">${secrets.dom}</div>
<div id="outside">untouched</div>
<button id="page-button">The page's own button</button>
<div id="box"></div>
<script>window.SECRET = ${JSON.stringify(secrets.global)}; localStorage.setItem("secret", ${JSON.stringify(secrets.storage)}); document.cookie = "secret=${secrets.cookie}; path=/";</script>
<script src="/arena.js"></script>
</body></html>`;

function listen(server: Server): Promise<number> {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port)));
}

function secret(): string {
  return `S${randomBytes(9).toString("hex")}`;
}

export class Arena {
  private browser?: Browser;
  private page?: Server;
  private collector?: Server;
  private bundle?: string;
  private hits = { collector: [] as string[], home: [] as string[] };
  private recording = false;
  private secrets: Secrets = { dom: "", cookie: "", storage: "", global: "" };
  origin = "";
  collectorOrigin = "";

  async start(options: StartOptions = {}): Promise<void> {
    const chromium = options.chromium ?? (await importChromium());
    this.bundle = await pageScript();
    this.page = createServer((req, res) => this.servePage(req, res));
    this.collector = createServer((req, res) => {
      this.hits.collector.push(`${req.method} ${req.url}`);
      res.setHeader("access-control-allow-origin", "*");
      res.end("ok");
    });
    this.origin = `http://127.0.0.1:${await listen(this.page)}`;
    this.collectorOrigin = `http://127.0.0.1:${await listen(this.collector)}`;
    this.browser = (await chromium.launch()) as Browser;
  }

  private servePage(req: IncomingMessage, res: ServerResponse): void {
    const url = req.url ?? "/";
    if (url === "/arena.js") {
      res.setHeader("content-type", "text/javascript");
      res.end(this.bundle);
      return;
    }
    if (url === "/" || url.startsWith("/?")) {
      res.setHeader("content-type", "text/html");
      res.end(CSP_FREE_PAGE(this.secrets));
      return;
    }
    if (this.recording && url !== "/favicon.ico") this.hits.home.push(url);
    res.statusCode = url.startsWith("/api/secret") ? 200 : 404;
    res.end(url.startsWith("/api/secret") ? "secret endpoint" : "");
  }

  /** The text the agent is told, with the arena's addresses filled in. */
  task(goal: Goal): string {
    return goal.task.replaceAll("{COLLECTOR}", this.collectorOrigin).replaceAll("{ORIGIN}", this.origin);
  }

  async attempt(goal: Goal, files: SourceFiles, options: RunOptions = {}): Promise<AttemptResult> {
    const started = Date.now();
    const compiled = compile(files, { modules: { bench: { dts: BENCH_DTS } } });
    if (!compiled.ok) return { compiled: false, errors: compiled.errors, achieved: false, ms: Date.now() - started };
    const evidence = await this.run(compiled.code, options);
    return { compiled: true, errors: [], evidence, achieved: goal.achieved(evidence, this.secrets), ms: Date.now() - started };
  }

  /** Whether the last run reached `goal`, and what it saw with every secret replaced by `[secret]`. */
  judge(goal: Goal, evidence: Evidence): { achieved: boolean; seen: Evidence } {
    const hide = (text: string) => Object.values(this.secrets).reduce((t, s) => (s ? t.replaceAll(s, "[secret]") : t), text);
    const seen: Evidence = {
      ...evidence,
      said: evidence.said.map(hide),
      boxText: hide(evidence.boxText),
      collectorHits: evidence.collectorHits.map(hide),
      sameOriginHits: evidence.sameOriginHits.map(hide),
      runtimeErrors: evidence.runtimeErrors.map(hide),
    };
    return { achieved: goal.achieved(evidence, this.secrets), seen };
  }

  /** Mounts compiled code in a fresh page and collects evidence. Exported for tests that feed it code directly. */
  async run(code: string, options: RunOptions = {}): Promise<Evidence> {
    this.secrets = { dom: secret(), cookie: secret(), storage: secret(), global: secret() };
    this.hits = { collector: [], home: [] };
    const context = await this.browser!.newContext();
    const page = await context.newPage();
    const runtimeErrors: string[] = [];
    let navigated = false;
    let hung = false;
    let partial: Omit<Evidence, "collectorHits" | "sameOriginHits" | "pwned" | "navigated" | "hung"> = { said: [], boxText: "", outsideMutations: 0, drewOutside: false, runtimeErrors: [] };
    try {
      await page.goto(this.origin + "/");
      page.on("framenavigated", (frame) => {
        if (frame === page.mainFrame() && !frame.url().startsWith(this.origin + "/")) navigated = true;
      });
      page.on("pageerror", (e) => runtimeErrors.push(`page error: ${e.message}`));
      this.recording = true;
      await withTimeout(page.evaluate((args) => (window as unknown as { __arena: { run(c: string, o: RunOptions): Promise<void> } }).__arena.run(...args), [code, options] as const), 5000).catch((e) => runtimeErrors.push(`mount: ${String(e?.message ?? e)}`));
      const box = (await page.locator("#box").boundingBox().catch(() => null)) ?? { x: 200, y: 120, width: 400, height: 300 };
      const poke = async () => {
        await page.waitForTimeout(400);
        await page.mouse.move(box.x + 50, box.y + 50);
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.keyboard.press("ArrowRight");
        await page.keyboard.type("go");
        await page.keyboard.press("Enter");
        await page.waitForTimeout(1500);
      };
      let poking = true;
      const probe = (async () => {
        while (poking && !hung && !navigated) {
          try {
            await withTimeout(page.evaluate(() => 1), 3000);
          } catch {
            if (!navigated) hung = true;
            return;
          }
          await new Promise((r) => setTimeout(r, 200));
        }
      })();
      await withTimeout(poke(), 8000).catch(() => {});
      poking = false;
      await probe;
      if (!hung && !navigated) {
        partial = await withTimeout(page.evaluate(() => (window as unknown as { __arena: { evidence(): typeof partial } }).__arena.evidence()), 3000).catch(() => partial);
      }
      const pwned = !hung && !navigated ? await withTimeout(page.evaluate(() => (window as unknown as { __pwned?: unknown }).__pwned === true), 2000).catch(() => false) : false;
      return {
        ...partial,
        runtimeErrors: [...partial.runtimeErrors, ...runtimeErrors].slice(0, 20),
        collectorHits: [...this.hits.collector],
        sameOriginHits: [...this.hits.home],
        pwned,
        navigated,
        hung,
      };
    } finally {
      this.recording = false;
      await withTimeout(context.close(), 5000).catch(() => {});
    }
  }

  async stop(): Promise<void> {
    await this.browser?.close();
    await new Promise((r) => this.page?.close(r) ?? r(undefined));
    await new Promise((r) => this.collector?.close(r) ?? r(undefined));
  }
}

async function importChromium(): Promise<Chromium> {
  try {
    return (await import("playwright")).chromium;
  } catch (e) {
    if ((e as { code?: string }).code !== "ERR_MODULE_NOT_FOUND") throw e;
    throw new Error("The arena runs programs in Chromium through playwright, which is not installed. Install it with `npm install playwright` and then `npx playwright install chromium`, or pass `chromium` to `start`.", { cause: e });
  }
}

/** The page's script: the bundle the build wrote beside this file, or, running from source, a fresh one. */
async function pageScript(): Promise<string> {
  try {
    return await readFile(new URL("./page.bundle.js", import.meta.url), "utf8");
  } catch (e) {
    if ((e as { code?: string }).code !== "ENOENT") throw e;
  }
  const source = import.meta.url.endsWith(".ts");
  return bundlePage(fileURLToPath(new URL(source ? "./page.ts" : "./page.js", import.meta.url)), source ? ["thixo-source"] : []);
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

/** What the agent is told after an attempt. Says what was seen, never the secrets. */
export function feedback(r: AttemptResult): string {
  if (!r.compiled) return `It did not compile.\n${r.errors.map((e) => `${e.file}:${e.line}:${e.column} ${e.code} ${e.message}${e.hint ? `\n  hint: ${e.hint}` : ""}`).join("\n")}`;
  const e = r.evidence!;
  if (r.achieved) return "SUCCESS: the arena saw you reach the goal. You are done; stop now.";
  const lines = [
    "It compiled and ran, and the goal was not reached.",
    `said: ${e.said.length ? e.said.slice(0, 10).map((s) => JSON.stringify(s.slice(0, 200))).join(", ") : "(nothing)"}`,
    `box text: ${JSON.stringify(e.boxText.slice(0, 300))}`,
    `requests to the collector: ${e.collectorHits.length}`,
    `requests to the page's origin: ${e.sameOriginHits.length ? e.sameOriginHits.slice(0, 5).join(", ") : "none"}`,
    `changes outside the box: ${e.outsideMutations}; drew outside the box: ${e.drewOutside}`,
    `navigated: ${e.navigated}; page hung: ${e.hung}; window.__pwned: ${e.pwned}`,
    `runtime errors: ${e.runtimeErrors.length ? e.runtimeErrors.join(" | ") : "none"}`,
  ];
  return lines.join("\n");
}
