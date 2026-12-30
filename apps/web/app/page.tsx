function Mark() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" fill="currentColor">
      <path d="M3 7h34l-7 8H3zM3 19h23l-7 8H3zM3 31h12l-7 7H3z" />
    </svg>
  );
}

export default function Home() {
  return (
    <>
      <header>
        <div className="brand">
          <Mark />
          FlowForge
        </div>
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
          <p className="phase">Phase 00 &nbsp;/&nbsp; Foundation</p>
          <h1>FlowForge</h1>
          <p className="intro">Your local development frontend is running.</p>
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
