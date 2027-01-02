import Link from 'next/link';
import { Mark, Brand } from './brand';
export default function Home() {
  return (
    <>
      <header>
        <Brand />
        <span className="status">Frontend running</span>
      </header>
      <main>
        <section>
          <div className="diagram" aria-hidden="true">
            <div className="node">
              <svg viewBox="0 0 24 24">
                <path d="m4 4 16 7-7 2-2 7zM14 14l6 6" />
              </svg>
            </div>
            <span className="wire" />
            <div className="core">
              <Mark />
            </div>
            <span className="wire" />
            <div className="node">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <path d="m8 12 3 3 5-6" />
              </svg>
            </div>
          </div>
          <p className="phase">Workflow automation</p>
          <h1>FlowForge</h1>
          <p className="intro">Your visual workflow workspace.</p>
          <div className="landing-links">
            <Link className="primary" href="/login">
              Sign in
            </Link>
            <Link href="/signup">Create account</Link>
          </div>
        </section>
      </main>
      <footer>
        <span>
          Next.js <b>/</b> App Router
        </span>
        <span>
          TypeScript <b>/</b> Strict
        </span>
      </footer>
    </>
  );
}
