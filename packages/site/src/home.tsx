import spin from "../programs/spin/main.thx";
import { Install } from "./install.tsx";
import { LiveProgram } from "./live-program.tsx";
import { Source } from "./source.tsx";

const SPIN = { "main.thx": spin };

export function Home() {
  return (
    <>
      <div className="hero">
        <h1>Let your users embed code in your site, safely.</h1>
        <p className="lead">
          thixo reads as TypeScript and React, and compiles to JavaScript that can't reach the page it runs in.
        </p>
        <div className="cta">
          <a className="button primary" href="#install">
            Get started
          </a>
          <a className="button" href="#playground">
            Try to break out
          </a>
        </div>
      </div>
      <section id="live" className="section">
        <h2>A live program</h2>
        <p>
          This spinner is thixo source, compiled in your browser by <code>@thixo/core</code> and mounted by{" "}
          <code>@thixo/react</code>. It draws and animates inside its box, and can't reach anything else on this page.
        </p>
        <div className="live">
          <LiveProgram files={SPIN} />
          <Source files={SPIN} />
        </div>
      </section>
      <section className="section">
        <h2>Get started</h2>
        <Install />
      </section>
      <section className="section more">
        <a className="card" href="#gallery">
          <h3>Gallery</h3>
          <p>Programs that drag, take keys and animate, each beside its source.</p>
        </a>
        <a className="card" href="#escapes">
          <h3>Escapes</h3>
          <p>Programs that reach past their box as JavaScript, and the error each gets as thx.</p>
        </a>
        <a className="card" href="#playground">
          <h3>Try to break out</h3>
          <p>Write a program and run it beside secrets planted in this tab. See what it can reach.</p>
        </a>
      </section>
    </>
  );
}
