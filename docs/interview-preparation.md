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

## Phase 2

**Plain English.** Workflows have owners. Each saved graph gets a separate frozen version. The API can tell whether PostgreSQL is reachable without affecting liveness.

**Technical summary.** Prisma 7 with the pg adapter, a reviewed transactional migration, relational ownership, JSONB shape checks, a snapshot trigger, an isolated Docker database suite and a bounded readiness endpoint.

**Interview pitch.** “I used a composite unique constraint for version numbers and a PostgreSQL trigger for immutable snapshots. I verified those rules by replaying the migration on an empty database and testing invalid writes. I also checked that the API stays live when its database is unavailable.”

**Resume bullet.** Implemented a PostgreSQL and Prisma persistence foundation with protected JSONB snapshots, connection pooling, migration replay and 13 isolated database integration tests.

Practice the [Phase 2 questions and exercise](learning/phase-02-database.md#interview-practice). Explain separately what a foreign key, a database trigger and an authorization check guarantee.

## Phase 3

**Plain English.** The browser signs in through Express. An HTTP-only cookie lets it return without knowing the session token. The server checks who owns a private workflow.

**Technical summary.** Better Auth uses the existing Prisma client and PostgreSQL session records. The Express boundary limits public auth methods, enforces origins, removes JSON token fields and injects authenticated identity. Playwright checks the real browser flow against disposable PostgreSQL.

**Interview pitch.** “I chose a database lookup for each protected request so revocation takes effect immediately. I tested two users with independent sessions and verified that supplying another owner's ID did not affect an owner-scoped Prisma lookup. I also replayed the authentication migration on existing workflow data.”

**Resume bullet.** Built email authentication and session revocation with Better Auth, Express and PostgreSQL, verified cross-user isolation, and automated browser testing for a responsive Next.js dashboard.

Practice the [Phase 3 interview questions](learning/phase-03-authentication.md#interview-practice). Live Google consent still requires provider credentials.
