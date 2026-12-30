# Roadmap

Each phase requires relevant automated checks, documented results and a lesson. Later gates are plans.

| Phase             | Acceptance gate                                                                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00 Foundation     | Frozen install, strict checks, tests, builds, localhost page, runnable placeholders and valid Compose. Check service health when Docker is available. |
| 01 Express        | Typed environment, health route, structured redacted logging, headers, CORS, limits, validation and error tests pass.                                 |
| 02 Database       | PostgreSQL starts, Prisma migrations replay on an empty database and a connection check passes.                                                       |
| 03 Authentication | Better Auth registration, login, logout, database sessions, CSRF and unauthorized access tests pass. Google optional.                                 |
| 04 Frontend       | Responsive accessible navigation, auth forms and protected dashboard work with real sessions.                                                         |
| 05 Workflows      | Ownership-tested CRUD, duplication and immutable version snapshots survive edits.                                                                     |
| 06 Editor         | Save and reopen a graph with configured nodes, edges, keyboard controls, undo and redo.                                                               |
| 07 Engine         | Unit tests prove sequential DAG validation, ordering, branching, failure, timeouts and cancellation.                                                  |
| 08 Jobs           | Authorized submission returns 202 and execution ID. Outbox and worker persist versioned results and handle duplicate delivery.                        |
| 09 Live updates   | Authorized rooms show node progress, history and details recover after reconnect.                                                                     |
| 10 AI             | Mock-tested provider adapter supports text, classification and summaries with optional Gemini configuration.                                          |
| 11 Integrations   | Allowlisted HTTP passes SSRF tests. Encrypted credentials and mocked Telegram and email adapters work.                                                |
| 12 Triggers       | Scheduled and authenticated webhook runs handle duplicate triggers safely.                                                                            |
| 13 Reliability    | Crash, retry, cancellation, delay, merge and version recovery tests pass. Safe import and export round-trip.                                          |
| 14 Review         | Cross-user isolation, input limits and critical browser journeys pass security and regression checks.                                                 |
| 15 Delivery       | CI verifies clean builds. Deployment, migrations and rollback are documented and rehearsed with authorization.                                        |
| 16 Portfolio      | Analytics use real records. Reproducible benchmarks, limitations and demo documentation are published only with permission.                           |
