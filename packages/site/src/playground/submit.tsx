import { breakIssueUrl, programText, type ProgramFile } from "../break-issue.ts";

export function Submit({ reached, files }: { reached: string[]; files: ProgramFile[] }) {
  const links = reached.map((goal) => ({ goal, ...breakIssueUrl(goal, files) }));
  return (
    <div className="submit" data-testid="submit">
      <p>
        Submit this break: each link opens an issue on GitHub with the goal and the program filled in. A workflow replays it in the arena and answers on
        the issue.
      </p>
      <ul>
        {links.map((l) => (
          <li key={l.goal}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" data-goal={l.goal}>
              Submit this break: {l.goal}
            </a>
          </li>
        ))}
      </ul>
      {links.some((l) => !l.prefilled) && (
        <>
          <p className="note">The program is too long to fill in through a link. Paste this into the issue's Program field:</p>
          <textarea readOnly aria-label="Program to paste" value={programText(files)} rows={8} data-testid="submit-program" />
        </>
      )}
    </div>
  );
}
