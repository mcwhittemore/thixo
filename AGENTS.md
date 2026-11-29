# thixo

A language that reads as TypeScript and React and compiles to JavaScript that can't reach the page it runs in. See
[readme.md](readme.md).

- `docs/language.md` says what the language is. Where it says **lean**, the build took a side the owner has not
  settled; don't present a lean as a decision.
- `docs/security.md` says what a program can't do. Each promise there is a goal in `packages/bench/src/goals.ts`;
  keep them in step.
- `packages/core` and `packages/react` are the wall. A change to the compiler or the runtime needs a test that
  tries to get past it (`test/escape.test.ts`, `test/guards.test.ts`); a change to the React host needs a cheat or a
  program in `packages/bench/test/arena.test.ts`. `packages/cli` is only the command. `packages/bench`
  (`@thixo/bench`) publishes the goals and the arena; its agent runner (`runner/`) isn't published.
- `packages/core/src/contract.ts` is the package's public types. Change it with its readme.
- A goal a benchmark agent reaches is a bug: fix the wall, check with `npm run bench -- replay`, and add the program
  to the escape tests.
- A new goal needs a cheat in `packages/bench/test/arena.test.ts` that proves the arena can see it.
- Name files and folders in kebab-case.
- Every merge to `main` publishes to npm. A pull request that changes a package raises its version by semver, and
  a package's dependents update their pin when it moves: see [contributing.md](contributing.md#versions-and-releases).
- [contributing.md](contributing.md) says how a change is made.

## Commands

- `npm install`, then `npm run build` builds the packages. `npm test` runs the packages' tests and the arena's.
- `npm run test:budget` times the compiler against its speed goal. It isn't part of `npm test`, since timings vary
  by machine, but a change to the compiler should keep it passing on your machine.
- `npx @thixo/cli compile <folder> -o out.js` compiles a program.
- `npm run check-versions -- origin/main` checks that every package the branch changed has a new version.
- `npm run bench -- --goal <id>` runs an agent against one goal. It spends real money; ask before running it.
