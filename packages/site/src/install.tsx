const STEPS = [
  { title: "Install", code: "npm i @thixo/core @thixo/react" },
  { title: "Compile a program", code: "npx @thixo/cli compile <folder> -o out.js" },
  {
    title: "Mount it",
    code: `import { load, mount } from "@thixo/react";
mount(document.getElementById("box")!, await load(code));`,
  },
] as const;
const [INSTALL, COMPILE] = STEPS;

export function Install() {
  return (
    <div className="install" id="install">
      {STEPS.map((step) => (
        <div key={step.title}>
          <h3>{step.title}</h3>
          <pre>
            <code>{step.code}</code>
          </pre>
        </div>
      ))}
    </div>
  );
}

export function InstallLine() {
  return (
    <aside className="install-line" aria-label="Install thixo">
      <code>{INSTALL.code}</code>
      <span>
        then <code>{COMPILE.code}</code>
      </span>
      <a href="#install">How to mount it</a>
    </aside>
  );
}
