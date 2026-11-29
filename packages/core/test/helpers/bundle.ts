// The compiler bundled the way a host would ship it, and a small program to compile with it.

import { join } from "node:path";
import { buildSync } from "esbuild";

export const SPIN = `import { useState, useFrame } from "thixo";

export default function Spin() {
  const [t, setT] = useState(0);
  useFrame((time) => setT(time));
  return (
    <svg width="200" height="200">
      <rect x="70" y="70" width="60" height="60" fill="teal" transform={\`rotate(\${t * 90} 100 100)\`} />
    </svg>
  );
}
`;

const entry = join(import.meta.dirname, "../../src/index.ts");

export function bundle(format: "esm" | "iife"): string {
  const r = buildSync({ entryPoints: [entry], bundle: true, minify: true, format, globalName: "thixo", platform: "neutral", write: false, logLevel: "silent" });
  return r.outputFiles[0].text;
}
