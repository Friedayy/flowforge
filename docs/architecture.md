# Architecture

Phase 3 has three independent entry points in one repository. Web and API listen on loopback. The worker remains a placeholder. The apps share compiler policy via @flowforge/config. The API also imports @flowforge/database. Remaining packages have empty export maps, so they expose no runtime functionality. ESLint restricts selected imports in web and engine. Relative paths can still bypass some boundaries, so review dependencies when adding code.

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
  Limit --> Auth[Better Auth before body parser] --> PostgreSQL
  Limit --> Me[GET /api/v1/me] --> Session[Session lookup] --> PostgreSQL
  Routes --> Health[GET /health]
  Routes --> Ready[GET /ready] --> PostgreSQL
  Routes --> Status[GET /api/v1/status]
  Routes --> Missing[404]
  JSON -->|Error| Errors[Central error handler]
  Routes -->|Error| Errors
```

Health reports only the API process. The health and status routes return a data object. Errors include an error code, message and requestId. Logs use route templates and omit headers, bodies, query strings and exception messages. Neither route contacts storage. Next.js uses the Better Auth React client and reads GET /api/v1/me with credentials. See [ADR 0005](decisions/0005-authentication.md).

## Current database foundation

```mermaid
erDiagram
  User ||--o{ Workflow : owns
  User ||--o{ Account : authenticates
  User ||--o{ Session : holds
  Session {
    text id PK
    text userId FK
    text token UK
    timestamptz expiresAt
    text ipAddress
    text userAgent
    timestamptz createdAt
    timestamptz updatedAt
  }
  Account {
    text id PK
    text userId FK
    text providerId "unique with accountId"
    text accountId
    text password "nullable hash"
    text accessToken
    text refreshToken
    text idToken
    text scope
    timestamptz accessTokenExpiresAt
    timestamptz refreshTokenExpiresAt
    timestamptz createdAt
    timestamptz updatedAt
  }
  Verification {
    text id PK
    text identifier
    text value
    timestamptz expiresAt
    timestamptz createdAt
    timestamptz updatedAt
  }
  Workflow ||--o{ WorkflowVersion : contains
  User {
    text id PK
    text name
    text email UK
    boolean emailVerified
    text image "nullable"
    timestamptz createdAt
    timestamptz updatedAt
  }
  Workflow {
    uuid id PK
    text ownerId FK
    text name
    timestamptz createdAt
    timestamptz updatedAt
  }
  WorkflowVersion {
    uuid id PK
    uuid workflowId FK "unique with number"
    int number "positive"
    jsonb definition
    timestamptz createdAt
  }
```

User maps to the SQL table user. Verification is independent and indexed by identifier. Account and Session index userId, and their foreign keys cascade on user deletion. Workflow records still restrict user deletion. Each edge is one-to-many, with a required parent and zero or more children. WorkflowVersion has a composite unique constraint on workflowId and number. A migration trigger protects snapshots against updates and deletes. See [ADR 0004](decisions/0004-postgresql.md) for index choices and future execution links.

The API server constructs a single database handle when configured. GET /ready receives its check function and performs SELECT 1. A two-second HTTP deadline bounds the response. The pool allows five connections with separate connection and query timeouts. Shutdown drains HTTP, awaits disconnect and keeps the existing ten-second overall deadline. PostgreSQL availability does not imply finished migrations or Redis health.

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
