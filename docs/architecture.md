# Architecture

Phase 0 has three independent entry points in one repository. Only web listens on a port. The apps share compiler policy via @flowforge/config. Other packages have empty export maps, so they expose no runtime functionality. ESLint restricts selected imports in web and engine. Relative paths can still bypass some boundaries, so review dependencies when adding code.

| Location              | Responsibility as features arrive                                  |
| --------------------- | ------------------------------------------------------------------ |
| apps/web              | Next.js presentation and client state                              |
| apps/api              | Express routes, authentication, ownership, use cases and Socket.IO |
| apps/worker           | Job consumption, cancellation and progress reporting               |
| packages/config       | Shared compiler settings                                           |
| packages/shared       | Browser-safe validated contracts                                   |
| packages/database     | Prisma, migrations and persistence                                 |
| packages/engine       | Pure graph rules and execution with injected node handlers         |
| packages/integrations | External provider adapters                                         |
| packages/queue        | Job contracts and Redis coordination                               |

## Planned execution path

```mermaid
flowchart LR
 Web -->|authenticated request| API
 API -->|execution and outbox in one transaction| PostgreSQL
 PostgreSQL --> Dispatcher --> BullMQ
 BullMQ --> Worker
 Worker --> Engine
 Worker -->|persist state| PostgreSQL
 Worker -->|progress via Redis| API
 API -->|authorized Socket.IO room| Web
```

The dispatcher will run within an existing process. An outbox records intent to enqueue in the same transaction as the execution. Redelivery is possible. Workers must guard duplicate state changes and side effects. Each execution references a frozen workflow version. After reconnect the browser requests durable state through the API. None of this path is live yet.
