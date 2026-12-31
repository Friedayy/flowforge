# Architecture

Phase 1 has three independent entry points in one repository. Web and API listen on loopback. The worker remains a placeholder. The apps share compiler policy via @flowforge/config. Other packages have empty export maps, so they expose no runtime functionality. ESLint restricts selected imports in web and engine. Relative paths can still bypass some boundaries, so review dependencies when adding code.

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

## Current HTTP path

The API entry point loads a validated subset of the environment and calls startServer. Node binds 127.0.0.1 on the configured port and owns connection draining. createApp builds an Express handler with no listener or signal side effects. See [decision 0003](decisions/0003-express-lifecycle.md).

```mermaid
flowchart LR
  Client --> Log[Request ID and log hook] --> Helmet --> Origin
  Origin -->|Denied| Forbidden[403]
  Origin -->|Preflight| Options[204]
  Origin -->|Continue| Limit[IP budget] --> JSON[JSON parser] --> Routes
  Routes --> Health[GET /health]
  Routes --> Status[GET /api/v1/status]
  Routes --> Missing[404]
  JSON -->|Error| Errors[Central error handler]
  Routes -->|Error| Errors
```

Health reports only the API process. Both read routes return a data object. Errors include an error code, message and requestId. Logs use route templates and omit headers, bodies, query strings and exception messages. Neither route contacts storage. No application-level authentication or frontend API integration exists yet.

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
