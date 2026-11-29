import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { InstallLine } from "./install.tsx";
import { pageFor, PAGES } from "./pages.tsx";

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const changed = () => setHash(location.hash);
    addEventListener("hashchange", changed);
    return () => removeEventListener("hashchange", changed);
  }, []);
  return hash;
}

function Site() {
  const hash = useHash();
  const current = pageFor(hash);

  useEffect(() => {
    const target = hash.slice(1);
    const anchor = target && current.anchors.includes(target) ? document.getElementById(target) : null;
    if (anchor) anchor.scrollIntoView();
    else scrollTo(0, 0);
  }, [hash, current]);

  return (
    <>
      <header className="topbar">
        <a className="brand" href="#home">
          thixo
        </a>
        <nav className="tabs" aria-label="Pages">
          {PAGES.map((p) => (
            <a key={p.id} href={`#${p.id}`} aria-current={p === current ? "page" : undefined}>
              {p.title}
            </a>
          ))}
        </nav>
        <a className="github" href="https://github.com/mcwhittemore/thixo">
          GitHub
        </a>
      </header>
      <main>
        {PAGES.map((p) => (
          <div key={p.id} id={p.id} className="page" hidden={p !== current}>
            {!p.anchors.includes("install") && <InstallLine />}
            {p.body()}
          </div>
        ))}
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Site />);
