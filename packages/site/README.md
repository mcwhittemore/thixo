# @thixo/site

The thixo demo site, live at [mcwhittemore.com/thixo](https://mcwhittemore.com/thixo/). It isn't
published to npm.

```sh
npm run build -w @thixo/site   # writes packages/site/dist
npm test -w @thixo/site        # builds it, serves it under /thixo/ and checks the program animates
```

`.github/workflows/pages.yml` builds it and deploys `dist` to GitHub Pages on every merge to `main`, and on
`workflow_dispatch`. The page loads its assets by relative path, so it works under the repo's subpath.

## Submit a break

When the playground sees a goal reached, it links to a new issue on this repo, opened with the
[Submit a break form](../../.github/ISSUE_TEMPLATE/submit-a-break.yml) and prefilled with the goal and the program.
`src/break-issue.ts` writes the link and reads the issue back. Each file is one fenced block named by its info
string (```` ```thx main.thx ````).

`.github/workflows/break.yml` answers the issue. Its replay job, which can only read the repo, runs
`scripts/src/replay-break.ts`: it parses the issue and runs `thixo test <goal> <folder>`, which runs the program
only inside Chromium. Its report job, which can write issues and never runs the program, runs
`scripts/src/break-report.ts`: it comments the verdict, labels a reached goal `hole` and leaves it open, and closes
the rest. To see what it would post without posting, run the two against a saved event:

```sh
npm run build
node --import tsx scripts/src/replay-break.ts event.json verdict.json
node --import tsx scripts/src/break-report.ts event.json verdict.json --dry-run
```
