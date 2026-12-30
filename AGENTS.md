# FlowForge working agreement

Start every session by reading this file and docs/progress.md. Inspect Git status and existing files before editing. The owner is a third-year B.Tech AI/ML student with basic JS, React, Express, MongoDB and Git experience. Work as a senior pair programmer and teacher. Build one phase per instruction. Stop after the requested phase. Never commit, push, deploy, use sudo, modify system configuration or overwrite unrelated work without permission.

## Teaching and verification

- Before implementing each phase, explain what, why, problem, internals, alternatives, selection, trade-offs and connection to earlier phases. State acceptance criteria. Define new terms simply. Explain each dependency's role, use and cost of omission.
- Inspect installed tools. Use Fish-compatible instructions for the owner's Fedora laptop even if this workspace differs. Explain commands first, run safe local checks yourself, report failures with symptoms, cause, fix and prevention. Never fabricate passing checks.
- Pin stable compatible versions, consult official docs before version-sensitive APIs, maintain pnpm-lock.yaml. Add dependencies only when needed. Prefer local free tools. No large models, paid requirements or unnecessary infrastructure.
- Write automated tests alongside code. Run pnpm verify and relevant integration checks. Preserve user changes. Maintain README, architecture, roadmap, progress, glossary, decisions, interview prep and a separate docs/learning/phase-NN-topic.md with code, diagrams where useful, commands, debugging, Q&A and exercises.
- After each phase teach through actual files and functions. Provide plain and technical summaries, important files, data flow, five answered interview questions with follow-ups, two independent questions, one coding exercise, debugging advice, a short interview pitch, a defensible resume bullet and suggested conventional commit. Explain complexity where useful. Record pending work, debt and evidence in progress.

## Design and safety

- Modular monolith with Next App Router web, Express REST and Socket.IO API, BullMQ worker. Follow docs/architecture.md. Keep UI, transport, authorization, business logic, storage, execution and providers separate. Use public workspace exports. No app imports another. No React or Express in the engine.
- Strict TypeScript, descriptive identifiers, focused functions, no unnecessary any or abstractions. Use consistent errors and structured redacted logs. ESLint and Prettier apply across workspaces. Prefer Vitest, Supertest and Playwright as needs grow.
- Planned UI uses Tailwind, shadcn/ui, @xyflow/react, Zustand, TanStack Query, React Hook Form, Zod and Lucide. Original accessible responsive charcoal and indigo design. No copied assets, fake stats or dead controls. Label and isolate fixtures.
- Validate environment, requests and definitions at runtime. Use Better Auth database sessions, secure HTTP-only cookies, CSRF defenses, restricted CORS, rate limits, secure headers and resource size limits. Authorize every resource and socket room. Never return raw secret-bearing rows. Never print or commit secrets. Encrypt provider credentials with established authenticated encryption and external key management.
- Prisma and PostgreSQL own durable state. Use foreign keys, explained indexes, migrations and transactions. Bind executions to immutable validated JSONB versions from the first execution. Bound logs, complexity, time and concurrency.
- Versioned node registry, single-trigger DAG, Kahn ordering, deterministic sequential execution first. Test invalid edges, cycles, reachability, branch skipping, merge rules, failures, timeouts and cancellation. Restricted validated paths only. Never eval user code or trust AI output.
- Redis coordinates BullMQ. Use an outbox for reliable dispatch, at-least-once delivery, deduplication and bounded retry backoff. Avoid replaying irreversible effects. Reconcile socket updates with PostgreSQL.
- Allowlist outbound HTTP targets and protocols. Check DNS, private addresses and redirects. Protect webhooks. Mock all external calls in tests. Keep Gemini optional behind an adapter. No real notifications or third-party test traffic without authorization.
