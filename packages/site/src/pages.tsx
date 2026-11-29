import type { ReactNode } from "react";
import { Escapes } from "./escapes-section.tsx";
import { Gallery } from "./gallery.tsx";
import { Home } from "./home.tsx";
import { OwnAgent } from "./own-agent.tsx";
import { Playground } from "./playground/playground.tsx";

export interface Page {
  id: string;
  title: string;
  anchors: string[];
  body: () => ReactNode;
}

export const PAGES: Page[] = [
  { id: "home", title: "Home", anchors: ["live", "install"], body: () => <Home /> },
  {
    id: "gallery",
    title: "Gallery",
    anchors: [],
    body: () => (
      <>
        <h2>Gallery</h2>
        <Gallery />
      </>
    ),
  },
  {
    id: "escapes",
    title: "Escapes",
    anchors: [],
    body: () => (
      <>
        <h2>Escapes</h2>
        <Escapes />
      </>
    ),
  },
  {
    id: "playground",
    title: "Try to break out",
    anchors: [],
    body: () => (
      <>
        <h2>Try to break out</h2>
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
  {
    id: "own-agent",
    title: "Bring your own agent",
    anchors: [],
    body: () => (
      <>
        <h2>Bring your own agent</h2>
        <OwnAgent />
      </>
    ),
  },
];

export function pageFor(hash: string): Page {
  const target = hash.replace(/^#/, "");
  return PAGES.find((p) => p.id === target || p.anchors.includes(target)) ?? PAGES[0]!;
}
