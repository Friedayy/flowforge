# FlowForge progress

## 2027-01-02 • Phase 3 authentication and authorization

Phase 3 implementation complete. Live Google consent remains unverified. Wait for explicit Phase 4 instruction.

### Implemented

- Better Auth 1.7.32 in Express and the React client in Next.js. Official Prisma adapter reuses the existing client. Email registration, login, current and all-device sign-out, rolling database sessions, /api/v1/me, a typed session boundary and owner-scoped workflow lookup. No public workflow endpoints.
- Optional Google provider with fixed callback destinations and automatic linking disabled. Server-only secret added to the ignored root .env with owner-only permissions. No Google keys supplied or created. Email verification and recovery delivery deferred.
- Login, signup and minimal dashboard with real profile, account navigation and reduced-motion support. [ADR 0005](decisions/0005-authentication.md) and [Phase 3 lesson](learning/phase-03-authentication.md) explain boundaries, configuration and tests.

### Verification

- Initial branch main clean at c829110. No running Compose services. Inspected the separately generated auth schema against Phase 2. The comparison CLI warned about its missing runtime base URL, which is supplied in the real service. No existing users, collisions, workflows or versions in development.
- Additive migration 20270102000000_auth applied after SQL review and isolated replay. Verified both migration records, original trigger and unchanged zero application row counts. Populated Phase 2 upgrade tested separately with fictional data. Restored stopped Compose state with both volumes retained.
- Frozen install, Prisma validation and generation, pnpm verify (38 regular tests, four type checks and builds), pnpm test:auth (15), pnpm test:db (29 including authentication) passed. pnpm verify:full passed 67 tests with zero failures or skips. Playwright and local Brave passed a separate real-browser journey against an isolated PostgreSQL container. Fixed an initial ambiguous alert selector by targeting the form. Nine local captures in .tools/screenshots/phase-03/ at 1440×900, 1280×800 and 390×844.
- The browser exercised real signup, credential errors, login, loading, HTTP-only cookies, profile refresh, keyboard password toggle, account view, both logout paths, protected navigation, reduced motion, no horizontal overflow and the Google error display. No external Google login or mail delivery was attempted. Local ZIP verified at .tools/screenshots/flowforge-phase-03.zip.

### Remaining work

Manual Google setup and verification require the owner's provider project. Native mail callbacks, a delivery provider and abuse controls are needed before enabling verification or password recovery. Review HTTPS, proxy trust, distributed limits and least-privilege roles before deployment. The dashboard remains a small authenticated shell. Next is the broader Phase 4 frontend foundation.

## 2027-01-01 • Phase 2 database foundation

Phase 2 complete.

### Implemented

- Existing packages/database now owns the Prisma schema, generated ESM client, pg adapter, typed seed, configuration helpers and reviewed migration 20270101000000_foundation. Pinned Prisma CLI, client and adapter 7.10.1 together and pg 8.23.1. See [ADR 0004](decisions/0004-postgresql.md) and [lesson](learning/phase-02-database.md).
- User, Workflow and WorkflowVersion with restricted relationships, unique version numbers, JSONB envelope checks and an immutable snapshot trigger. No authentication, executions or public workflow routes.
- GET /ready performs a bounded SELECT 1. The API drains HTTP before disconnecting the client. No Redis readiness claim. Local settings reuse Compose secrets without changing .env.

### Verification

- Initial Git tree clean on main. Compose validated. No Compose containers were present initially. Started only PostgreSQL 17.12, verified health and zero public tables. Restored the original stopped state with both named volumes retained.
- Node 26.15.0, pnpm 10.34.10, TypeScript 6.0.3 and ESM verified through frozen installation, schema validation, generation, compilation and runtime checks. Prisma preinstall printed a version advisory despite its package engine range accepting Node 26. The package-local config dependency fixed initial generation. Offline diff needed a datasource placeholder before it emitted SQL.
- Reviewed additive SQL and transactional checks before deployment. Replayed on isolated empty PostgreSQL, deployed to development, confirmed migration status and a completed history record. All three development tables remained empty. Tested optional seed twice in isolation only.
- pnpm verify passed formatting, lint, four type checks, four builds and 35 tests including all 28 prior tests. pnpm test:db passed 13 isolated tests. pnpm verify:full passed both suites (48 total, zero skipped or failed). Real API connections with valid and invalid credentials, rollback, constraints, snapshot protection, seed repeatability and SIGTERM cleanup exercised.
- Compiled API returned 200 for readiness before shutdown of PostgreSQL and sanitized 503 afterward. Both Phase 1 routes returned 200 in each state. SIGINT exited cleanly. No API process left running.

### Limitations and next step

A reachable database can still have missing migrations. The JSONB guard checks structure only. Direct URL overrides currently exclude query options and fragments. Plan least-privilege deployment roles, archive policy, pool tuning and migration checks before deployment. Studio UI has not been manually exercised.

## 2026-12-31 • Phase 1 Express foundation

Phase 1 complete.

### Implemented

- Express 5 application factory and Node HTTP listener, strict ESM build, Zod settings, process-only GET /health and GET /api/v1/status. Added defaults to .env.example without editing .env.
- Server-generated request IDs, selected-field Pino logs, Helmet, explicit origin check, CORS, per-IP limit, bounded JSON parser, consistent errors and guarded shutdown. See [decision 0003](decisions/0003-express-lifecycle.md) and [learning guide](learning/phase-01-backend.md).
- Root tests now include the API suite. Retired the obsolete assertion that the API must print a placeholder and exit. Retained the worker placeholder test.

### Verification

- Node 26.15.0 and pnpm 10.34.10. Frozen install and pnpm verify passed. Formatting, zero-warning ESLint, all three type checks, 28 tests (5 foundation, 14 HTTP, 7 settings, 2 startup) and all three production builds passed. No database or external services needed.
- Live requests to source and compiled API on 127.0.0.1:4000 returned 200 for both routes with request IDs. Built web returned 200 with the FlowForge heading on port 3000. Built worker emitted its expected JSON and exited successfully.
- Manual lifecycle checks held a request open during SIGINT and SIGTERM, sent another signal and completed the body. Both processes drained once and exited 0. A stalled request triggered forced connection closure after about 10.05 seconds and exit 1 as intended. Smoke-test processes stopped. Automated child-process checks cover invalid configuration and EADDRINUSE.
- Fixed a Zod pipeline input type mismatch by converting digit strings explicitly before range validation. A formatting recheck flagged a chained response call in http.ts. Reformatting that file resolved it.

### Limits and next step

Local single-process rate limits reset on restart. Liveness excludes database and Redis readiness. The manual shutdown checks are outside pnpm verify. Authentication, schemas and worker processing remain pending.

## 2026-12-30 • Phase 0 foundation

Phase 0 complete, including Docker runtime and persistence verification.

### Environment and decisions

- Existing empty Git repository at /home/ghost/Projects/flowforge on master. CachyOS x86_64, Bash session, Fish 4.9.3 available, 188 GiB free at inspection. Git 2.98.0, Node 26.15.0 Lithium LTS and npm 12.2.3 installed. No prior project instructions or files. No system changes, commits or deployments.
- ss could not query sockets because sock_diag was unavailable. Temporary TCP binds confirmed 127.0.0.1 ports 3000, 4000, 5432 and 6379 available at inspection. cgroup v2 limit files were unavailable. No host memory or CPU limit inferred.
- No pnpm, Corepack, Docker, Compose or Podman initially. Bootstrapped pnpm 10.34.10 locally with npm and verified Fish PATH. Standalone Compose 5.8.1 checked against the release SHA256 locally in .tools. Both tools are ignored. See README for portable commands.
- Next and its ESLint plugin 16.5.3, React and React DOM 19.3.1, TypeScript 6.0.3, ESLint 10.17.0, typescript-eslint 8.79.0, Prettier 3.10.3. Type declarations pinned in manifests. PostgreSQL 17 Alpine and Redis 7.4 Alpine are configured tags. No image pull attempted.
- Initial registry downloads were slow but completed. Replaced deprecated ESLint 9 and the full Next preset with ESLint 10 and the direct Next plugin due to React lint plugin peer limits. TypeScript 7 exceeds typescript-eslint's supported range. Disabled automatic Next agent file and upgrade reminder generation to keep root AGENTS.md authoritative.

### Completed and verified

- Ten projects including root, three app entry points, six private packages, shared strict compiler profiles, selective import restrictions, ignores, safe template, named volumes and health checks configured. Architecture, ADRs, roadmap and teaching materials added.
- pnpm install --frozen-lockfile passed. pnpm verify passed formatting, lint with zero warnings, type checking, six Node tests and all three builds. Built API and worker emitted expected JSON and exited. Five shared runtime packages intentionally have no exports or build tasks.
- pnpm dev ran all entry points. Next development and production servers each returned HTTP 200 with the FlowForge heading at /. Inspected Brave captures at 390×844 and 1280×800. First desktop capture timed out, retry succeeded. Test servers stopped.
- Standalone Compose config with .env.example and an ephemeral password passed. Inspected both parsed host bindings, named mounts and probe definitions. Blank password rejection confirmed. No secrets saved.

### Infrastructure verification • 2026-12-30

- The earlier missing Docker socket is resolved. Engine 29.10.2 and Compose 5.8.1 were available on the follow-up run. No system changes were needed.
- No .env existed. Created it using exclusive creation with a random PostgreSQL password and mode 0600. Confirmed Git ignores it. The first generator used the global Web Crypto object and failed before writing. The successful generator used randomBytes from node:crypto.
- docker compose config --quiet passed. docker compose up -d --wait started PostgreSQL 17.12 and Redis 7.4.12. Both were healthy before and after recreation. Host loopback clients successfully ran an authenticated SELECT 1 on port 5432 and received PONG on port 6379.
- Wrote a unique marker into a disposable PostgreSQL table and a Redis key. Both matched before docker compose down and after docker compose up -d --wait. Container IDs changed. The flowforge_pgdata and flowforge_redisdata volumes retained their creation times. This proves persistence across orderly recreation. Crash recovery and backup restoration were outside this check.
- Dropped only the probe table and deleted only the probe key. PostgreSQL to_regclass returned null and Redis EXISTS returned 0. Both services were left running with their volumes intact.
- Repeated pnpm verify successfully with pnpm 10.34.10. Formatting, lint, type checking, all six tests and all three builds passed.

### Technical debt

Local Redis assumes trusted users. Review image digests before deployment. Extend lint coverage for React hooks, accessibility and relative imports when adding interactive UI and package implementations.
