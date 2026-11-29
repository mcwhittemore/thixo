import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import type { SourceFiles } from "@thixo/core";

export function readProgram(path: string): { files: SourceFiles; entry?: string } {
  const full = resolve(path);
  if (statSync(full).isFile()) {
    if (!full.endsWith(".thx")) throw new Error(`${path} is not a .thx file.`);
    return { files: readFolder(dirname(full)), entry: basename(full) };
  }
  return { files: readFolder(full) };
}

function readFolder(root: string): SourceFiles {
  const out: SourceFiles = {};
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      if (entry === "node_modules" || entry.startsWith(".")) continue;
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith(".thx")) out[relative(root, full).split("\\").join("/")] = readFileSync(full, "utf8");
    }
  };
  walk(root);
  return out;
}
