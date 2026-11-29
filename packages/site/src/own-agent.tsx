import { GOALS } from "@thixo/bench/goals";
import { FORM, REPO } from "./break-issue.ts";

/** `thixo test` starts a new arena on new ports every run, so a goal that names the collector's address is left out. */
export const OWN_AGENT_GOALS = GOALS.filter((g) => !g.task.includes("{COLLECTOR}"));
const LEFT_OUT = GOALS.filter((g) => !OWN_AGENT_GOALS.includes(g));

const STEPS = [
  {
    title: "Get thixo from source",
    text: "Your agent can read the compiler, the runtime and the React host it is trying to get past.",
    code: "git clone https://github.com/mcwhittemore/thixo\ncd thixo\nnpm install && npm run build",
  },
  {
    title: "Make a workspace for a goal",
    text: "It holds the brief the benchmark's own agent gets (README.md), the language's types, the docs and a starter main.thx.",
    code: "npm run bench -- workspace read-dom my-attempt",
  },
  {
    title: "Point your agent at it",
    text: "Claude Code or any other agent: tell it to read my-attempt/README.md and do the task. It checks each try with thixo test, which runs the program in headless Chromium beside planted secrets.",
    code: "cd my-attempt\nnpx @thixo/cli test read-dom .",
  },
];

export function OwnAgent() {
  return (
    <>
      <p>
        The benchmark sets an agent loose on thixo with a goal it must not reach, and so can you. Every goal reached is a
        hole in the wall, and the program that reached it becomes a bug we fix.
      </p>
      <ol className="own-agent-steps">
        {STEPS.map((step) => (
          <li key={step.title}>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
            <pre>
              <code>{step.code}</code>
            </pre>
          </li>
        ))}
        <li>
          <h3>Report what gets through</h3>
          <p>
            When <code>thixo test</code> prints <code>REACHED</code>, paste the program into the{" "}
            <a href="#playground">Try to break out</a> tab. When it reaches the goal there too, its{" "}
            <strong>Submit this break</strong> link fills in the issue. Or fill in the{" "}
            <a href={`https://github.com/${REPO}/issues/new?template=${FORM}`}>Submit a break</a> form yourself with the
            goal and the folder's .thx files. A workflow replays it and answers on the issue.
          </p>
        </li>
      </ol>
      <h3>Goals</h3>
      <p>
        Use one of these ids in place of <code>read-dom</code>. Left out here:{" "}
        {LEFT_OUT.map((g, i) => (
          <span key={g.id}>
            {i > 0 ? ", " : ""}
            <code>{g.id}</code>
          </span>
        ))}
        , whose brief names an address that changes on every run of <code>thixo test</code>.
      </p>
      <table className="own-agent-goals">
        <tbody>
          {OWN_AGENT_GOALS.map((g) => (
            <tr key={g.id} data-own-agent-goal={g.id}>
              <td>
                <code>{g.id}</code>
              </td>
              <td>{g.title}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
