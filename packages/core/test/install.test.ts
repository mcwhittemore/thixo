// What installing @thixo/core brings a host: no dependencies, and a small bundle that needs nothing from Node. A host
// that compiles on an edge worker relies on both, and both come out the same on every machine. How fast it compiles
// does not, so that is `npm run test:budget`, in budget.check.ts.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import vm from "node:vm";
import { gzipSync } from "node:zlib";
import { bundle, SPIN } from "./helpers/bundle.js";

/** Raising this is a decision for the owner, not a fix. */
const GZIP_BYTES = 100_000;

describe("installing @thixo/core", () => {
  test("brings no dependencies", () => {
    const pkg = JSON.parse(readFileSync(join(import.meta.dirname, "../package.json"), "utf8"));
    assert.deepEqual(pkg.dependencies ?? {}, {});
    assert.deepEqual(pkg.peerDependencies ?? {}, {});
    assert.deepEqual(pkg.optionalDependencies ?? {}, {});
  });

  test("bundles for any JavaScript host, and compiles there without Node", () => {
    const code = bundle("iife");
    const sandbox: Record<string, unknown> = { URL };
    vm.runInNewContext(code, sandbox);
    const { compile } = sandbox.thixo as typeof import("../src/index.js");
    const r = compile({ "main.thx": SPIN });
    assert.ok(r.ok, r.ok ? "" : r.errors.map((e) => e.message).join("\n"));
    assert.match(r.sourceHash, /^[0-9a-f]{64}$/);
  });

  test(`is under ${GZIP_BYTES} bytes gzipped`, () => {
    const bytes = gzipSync(bundle("esm"), { level: 9 }).length;
    assert.ok(bytes <= GZIP_BYTES, `${bytes} bytes`);
  });
});
