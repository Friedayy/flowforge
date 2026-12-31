# Interview preparation

## Phase 0

**Plain English.** One setup command prepares the projects. Each program starts separately, and the same quality checks run across them.

**Technical summary.** A private pnpm workspace links three applications to shared strict TypeScript profiles. Next renders a static App Router route. Node runs the two placeholders. Compose describes local stateful dependencies. Both services passed health checks and retained test data across container recreation.

**Thirty-second explanation.** “I separated the web app, API and worker so each has a clear entry point. They share compiler rules, and I test the resolved settings so a local override cannot silently weaken the checks I cover. I verified the page over HTTP and checked the Compose configuration separately. The API and worker are still scaffolds.”

**Resume bullet.** Built a pnpm monorepo with a Next.js development page, two TypeScript entry points, automated foundation checks and loopback-only PostgreSQL and Redis Compose configuration.

Practice the [five questions, follow-ups and exercise](learning/phase-00-foundation.md#interview-practice) aloud. Trace GET / before discussing future architecture.

## Phase 1

**Plain English.** The API now answers two requests, rejects invalid input and handles shutdown without immediately interrupting active clients.

**Technical summary.** A strict ESM Express 5 factory receives validated settings. A separate Node listener manages process signals. Supertest exercises middleware and response contracts. Child-process tests verify failure exits.

**Interview pitch.** “I separated Express routing from the HTTP listener so I could exercise the full middleware chain without taking a fixed port. I correlated sanitized JSON errors with structured logs using request IDs. I also tested shutdown with an active request and confirmed that a stalled connection hit the ten-second deadline.”

**Resume bullet.** Built an Express 5 and TypeScript API foundation with runtime configuration validation, structured request logging, bounded shutdown and 23 API tests covering HTTP behavior, settings and startup failures.

Practice the [15 questions, follow-ups and exercise](learning/phase-01-backend.md#interview-practice). Explain why a successful health response cannot establish that a future database-backed operation will work.
