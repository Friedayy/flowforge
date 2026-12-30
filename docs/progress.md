# FlowForge progress

## 2026-12-30 • Phase 0 foundation

Phase 0 complete, including Docker runtime and persistence verification. Stop here until the owner requests Phase 1.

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

### Next step

On explicit instruction, start Phase 1 with the Express API foundation and tests. No HTTP API, worker loop, authentication, database schema, graph execution or AI exists yet.
