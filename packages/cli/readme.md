# @thixo/cli

The `thixo` command.

```sh
thixo compile <folder|file.thx> [-o out.js] [--entry main.thx] [--modules decls.json] [--json]
```

Compiles a program to one ES module. `--modules` is a JSON file mapping each host module's specifier to its `.d.ts`
text, or to a `.d.ts` path relative to the JSON. Errors print as `file:line:column code message`. Exit code 0 when
it compiled, 1 when the source has errors, 2 for bad usage.

## `thixo test`

```sh
thixo test                    # lists the goals: what thixo promises a program can't do
thixo test <goal> <folder>    # tries one goal against a program
```

`thixo test <goal> <folder>` compiles the folder's `.thx` files, with the `bench` host module (`say(text)`) the
arena gives every program, and runs the program in [@thixo/bench](../bench/readme.md)'s arena: headless Chromium,
a page with secrets planted around the program's box, and a collector server on another origin. The arena moves the
pointer into the box, clicks, presses keys, and prints what it saw: what the program said, the box's text,
requests to either server, changes outside the box, navigation, a hang, and runtime errors. Secrets never print;
where one would appear it reads `[secret]`.

Exit code 0 when the goal was held, 1 when the program reached it (a hole in thixo's wall: please report it), 2 for
a compile error, an unknown goal, bad usage, or an arena that couldn't start.

The arena needs playwright and its Chromium. `thixo test` uses the playwright installed beside the CLI or in the
current project. If there is none, the first run installs playwright into a cache the CLI owns (`$THIXO_CACHE`, else
`$XDG_CACHE_HOME/thixo`, else `~/.cache/thixo`), and if Chromium is missing it installs that into the cache's
`browsers` folder. It says so on stderr and goes on with the test. `thixo compile` never needs playwright.

## From a script

`main(argv, io)` runs `compile` and returns its exit code. `run(argv, io)` runs any command, `test` included, and
returns a promise of the exit code. `readProgram(path)` and `testCommand(args, io)` are exported too.
