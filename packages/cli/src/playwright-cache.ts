// Finds playwright and its Chromium for `thixo test`: the CLI's own, the project's, or a copy the CLI installs once
// into its cache (`$THIXO_CACHE`, else `$XDG_CACHE_HOME/thixo`, else `~/.cache/thixo`).

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Chromium } from "@thixo/bench";

export const PLAYWRIGHT_VERSION = "1.65.1";

interface Say {
  write(s: string): unknown;
}

interface Playwright {
  chromium: { launch(options?: { executablePath?: string }): Promise<object>; executablePath(): string };
}

export function cacheDir(): string {
  return process.env.THIXO_CACHE ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "thixo");
}

function find(from: string): string | undefined {
  try {
    return createRequire(from).resolve("playwright/package.json");
  } catch {
    return undefined;
  }
}

function run(command: string, args: string[], env: NodeJS.ProcessEnv, what: string): void {
  const r = spawnSync(command, args, { env, stdio: ["ignore", 2, 2], shell: process.platform === "win32" });
  if (r.status !== 0) throw new Error(`thixo: ${what} failed${r.error ? `: ${r.error.message}` : ` with exit code ${r.status}`}.`);
}

function locate(cache: string, log: Say): string {
  const found = find(import.meta.url) ?? find(join(process.cwd(), "package.json")) ?? find(join(cache, "package.json"));
  if (found) return found;
  log.write(`thixo: playwright is not installed. Installing playwright@${PLAYWRIGHT_VERSION} into ${cache} (once)...\n`);
  mkdirSync(cache, { recursive: true });
  run("npm", ["install", "--prefix", cache, "--no-audit", "--no-fund", "--loglevel=error", `playwright@${PLAYWRIGHT_VERSION}`], process.env, "installing playwright");
  const installed = find(join(cache, "package.json"));
  if (!installed) throw new Error(`thixo: installed playwright into ${cache} but can't find it there.`);
  return installed;
}

const missingBrowser = (e: unknown) => /Executable doesn't exist/.test(String((e as Error)?.message ?? e));

/** Playwright's `chromium`. Finding it installs playwright into the cache if needed; launching installs Chromium. */
export async function chromium(log: Say): Promise<Chromium> {
  const cache = cacheDir();
  const browsers = join(cache, "browsers");
  if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(browsers) && readdirSync(browsers).length > 0) process.env.PLAYWRIGHT_BROWSERS_PATH = browsers;
  const root = dirname(locate(cache, log));
  const mod = (await import(pathToFileURL(join(root, "index.js")).href)) as Playwright & { default?: Playwright };
  const pw = mod.chromium ? mod : mod.default!;
  return {
    async launch() {
      try {
        return await pw.chromium.launch();
      } catch (e) {
        if (!missingBrowser(e)) throw e;
      }
      log.write(`thixo: Chromium for playwright is not installed. Installing it into ${browsers} (once)...\n`);
      const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: browsers };
      run(process.execPath, [join(root, "cli.js"), "install", "chromium"], env, "installing Chromium");
      const where = spawnSync(process.execPath, ["-e", `process.stdout.write(require(${JSON.stringify(root)}).chromium.executablePath())`], { env, encoding: "utf8" });
      const executablePath = where.stdout.trim();
      if (where.status !== 0 || !executablePath) throw new Error(`thixo: installed Chromium into ${browsers} but can't find it there.`);
      log.write("thixo: installed. Running the test.\n");
      return pw.chromium.launch({ executablePath });
    },
  };
}
