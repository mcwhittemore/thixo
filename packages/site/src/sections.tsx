import type { ReactNode } from "react";
import spin from "../programs/spin/main.thx";
import { Escapes } from "./escapes-section.tsx";
import { Gallery } from "./gallery.tsx";
import { LiveProgram } from "./live-program.tsx";
import { Playground } from "./playground/playground.tsx";
import { Source } from "./source.tsx";

const SPIN = { "main.thx": spin };

export interface Section {
  id: string;
  title: string;
  body: () => ReactNode;
}

export const SECTIONS: Section[] = [
  {
    id: "live",
    title: "A live program",
    body: () => (
      <>
        <p>
          This spinner is thixo source, compiled in your browser by <code>@thixo/core</code> and mounted by{" "}
          <code>@thixo/react</code>. It draws and animates inside its box, and can't reach anything else on this page.
        </p>
        <div className="live">
          <LiveProgram files={SPIN} />
          <Source files={SPIN} />
        </div>
      </>
    ),
  },
  {
    id: "gallery",
    title: "Gallery",
    body: () => <Gallery />,
  },
  {
    id: "escapes",
    title: "Escapes",
    body: () => <Escapes />,
  },
  {
    id: "playground",
    title: "Try to break out",
    body: () => (
      <>
        <p>
          Write thx and run it beside secrets planted in this tab. Your program may import <code>say</code> from{" "}
          <code>"bench"</code> to show text. The page moves the pointer into the box, clicks it and presses keys, then
          reports which goals it saw your program reach. The goals are the benchmark's, from{" "}
          <code>packages/bench/src/goals.ts</code>.
        </p>
        <Playground />
      </>
    ),
  },
];
