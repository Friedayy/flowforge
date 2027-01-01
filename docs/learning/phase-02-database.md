# Phase 2 • PostgreSQL and Prisma

The Phase 1 API could answer requests without storing anything. Phase 2 adds durable ownership, editable workflow metadata and protected snapshots. There are still no workflow routes, sign-in or execution code. Learn the schema through the tests, which write only to a disposable PostgreSQL instance.

## From MongoDB to PostgreSQL

PostgreSQL stores rows in tables with declared column types and constraints. SQL is the language we use to query or change that data. NoSQL describes several other database families. MongoDB, for example, can embed an array of workflow documents inside an owner document. It also supports references and transactions. Here separate tables make it easy to enforce valid ownership and fetch a single version without loading an owner's whole history.

Normalization means recording each fact in one appropriate place. If the owner edits their display name, only the user row changes. If a workflow is renamed, existing snapshots stay intact. A graph's variable collection of nodes and edges travels together, so we keep that part as JSONB. This approach trades some database-level validation of the graph's internals for a simpler way to load a complete definition.

## Read the actual model

```mermaid
erDiagram
  User ||--o{ Workflow : owns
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

See [schema.prisma](../../packages/database/prisma/schema.prisma) and the [migration SQL](../../packages/database/prisma/migrations/20270101000000_foundation/migration.sql) side by side.

- A **primary key** identifies one row. A user has a caller-supplied string ID so Better Auth can provide its own identifier in Phase 3. The other two models use native UUID columns with Prisma-generated values. A direct SQL insert must supply its own UUID.
- User maps to the lowercase user table. Its name, unique email, emailVerified flag, optional image and timestamps match the intended core identity. Only image may be null. Email verification starts false. Existing uniqueness distinguishes case. Revisit normalization before accepting sign-ups. No password fields or account rows were added.
- A **foreign key** links a child to a real parent. Every Workflow.ownerId references a User.id, and every WorkflowVersion.workflowId references a Workflow.id. A workflow name can repeat. A user may own no workflows. A workflow may initially have no snapshots.
- Both foreign keys use RESTRICT on parent updates and deletion. This blocks removing an owner whose workflows still exist or changing a referenced primary key. Renaming a workflow remains valid. Enforcing ownership in a future API still requires checking the current session.
- Mutable rows have createdAt and updatedAt. PostgreSQL supplies insertion defaults. Prisma updates updatedAt for ordinary changes sent through the client. A direct SQL update must maintain it explicitly. The snapshot only needs createdAt because it is immutable. Timestamptz stores instants and displays them using the session time zone.
- Each version number is positive. The pair (workflowId, number) is unique. Two different workflows can both have version 1. Concurrent saves choosing the same next number cannot both succeed. A later save operation must handle that conflict.
- JSONB preserves JSON values, including arrays, without preserving textual whitespace or object key order. SQL requires an object with nodes and edges arrays. The explicit key-existence test matters because a SQL CHECK can pass when its result is unknown. Missing JSON keys can otherwise slip through. Graph reachability, node configuration and runtime validation remain later work.

### Relationship types

**One-to-one** means at most one matching partner on each side, such as a hypothetical unique user profile row. A unique foreign key can enforce that maximum. **One-to-many** describes both links in our diagram. Each child holds the parent's ID. **Many-to-many** would allow a user to collaborate on several workflows and a workflow to have several collaborators. A join table with two foreign keys could represent membership. Neither the profile nor the collaboration table is needed today.

### Why these indexes?

Imagine the dashboard requesting one user's workflows ordered by most recently edited. The index begins with ownerId and continues with descending updatedAt. This matches the filter and ordering. The composite unique index on workflowId and number can support version lookup and backward scans for the latest version. Another index on workflowId alone would overlap it.

A B-tree lookup typically descends roughly O(log n) levels in the number of entries, then visits matching records. Reading k adjacent index entries adds roughly O(k) work before table fetches. Index storage grows with the row count and inserts must maintain each index. PostgreSQL may choose a sequential scan on small tables. No measured speedup is claimed.

## How the code reaches PostgreSQL

An object-relational mapper translates operations on models into SQL. Prisma Client is generated from the schema. Its TypeScript types describe fields, allowed filters and returned relationships. A misspelled field can fail type checking before the database is contacted. Types cannot guarantee that an owner still exists at write time. PostgreSQL constraints supply that guarantee.

| Dependency                | Role and alternative                                                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| prisma 7.10.1             | Development CLI for generating the client, validating models, migrations and Studio. Without it we would need another schema and migration workflow. |
| @prisma/client 7.10.1     | Runtime used by generated typed queries. Handwritten SQL would need its own result typing and mapping.                                               |
| @prisma/adapter-pg 7.10.1 | Connects Prisma 7 to the PostgreSQL driver. This client needs a driver adapter.                                                                      |
| pg 8.23.1                 | Supplies PostgreSQL communication and pooling behind the adapter. A separate application pool would duplicate its work.                              |

The three Prisma packages share one release. [prisma.config.ts](../../packages/database/prisma.config.ts) specifies paths and accepts the connection setting for CLI operations. The schema configures ESM TypeScript output. The package compiles generated and handwritten TypeScript to dist and exports its public entry point with declarations. Rerun pnpm db:generate after schema or database source edits. Generated files are ignored.

Read [src/index.ts](../../packages/database/src/index.ts). createDatabase builds one client per call, so the server calls it once at startup, never inside a route. A pool reuses up to five open connections for that process. More API or worker processes would each have their own budget. The adapter receives connection settings and owns the pool. Repeated disconnect calls share one promise. The client opens connections on demand.

### Configuration safety

The shared [environment helper](../../packages/database/src/environment.ts) reads the optional root .env using Node and applies shell overrides. If DATABASE_URL is provided, it must be a direct PostgreSQL URL with encoded credentials and database name. For this local phase, query options and fragments are rejected. Otherwise the helper assembles a loopback connection from separate Compose settings and calls encodeURIComponent on the components. A literal @ in a password must be encoded as data so it does not become a URL separator. Encoding is reversible and provides no secrecy.

The API validates the result with Zod. Missing database configuration leaves liveness available and readiness unavailable. Partial Compose settings fail at startup. Avoid printing process.env, raw Prisma errors, resolved Compose configuration or full connection strings.

### Querying relations

This excerpt from the integration suite loads a user, their workflows and the snapshots of each workflow.

```ts
const result = await client.user.findUniqueOrThrow({
  where: { id: user.id },
  include: { workflows: { include: { versions: true } } },
});
```

The nested result is convenient for this small test. A growing dashboard should select only needed fields and paginate results. Returning the complete database record directly from a route could expose private fields.

## Transactions, ACID and rollback

A transaction groups operations into one unit. The optional [seed](../../packages/database/src/seed.ts) checks for an existing fictional ID or email and inserts a nested owner, draft and first version only if both are free. Running it again leaves existing edits untouched. It accepts only development mode, a local Compose-derived connection and the default database name. It rejects explicit URL overrides. It creates no provider credentials.

The integration suite deliberately throws after inserting a row. The real test also checks that a later lookup returns null. Here is the essential pattern.

```ts
await client.$transaction(async (tx) => {
  await tx.user.create({ data: userData() });
  throw new Error('intentional rollback');
});
```

- **Atomicity** means the insert is undone when the transaction fails.
- **Consistency** means committed changes must satisfy declared rules, such as a valid owner.
- **Isolation** controls what concurrent transactions can observe. PostgreSQL normally uses Read Committed. Transactions can still race, which is why we keep the unique constraint.
- **Durability** means committed data survives normal restarts with persistent storage and durability settings. A named volume is still no substitute for backups. The test container intentionally uses temporary storage.

## Migrations and immutability

A migration is an ordered SQL change with a recorded history. We used Prisma migrate diff from an empty schema, inspected the generated SQL and added a transactional wrapper, checks and trigger. The reviewed file contains a PostgreSQL trigger that raises an error before a version row can be updated or deleted. Prisma may offer update and delete methods for this model. PostgreSQL rejects their use. PostgreSQL administrators can still change the schema.

A future Execution will reference the specific version's primary key. Editing a workflow will insert another snapshot. A query that always loads the newest definition would make historical results misleading. There are no execution rows or tables yet.

Prisma generate creates TypeScript code. Migrate deploy applies the SQL files. Migrate status compares migration records with files. Changing only schema.prisma cannot install custom trigger logic. A deployed migration is history. Make a new reviewed migration for subsequent changes.

## Liveness, readiness and shutdown

```mermaid
sequenceDiagram
  participant C as Client
  participant A as Express
  participant P as Prisma and pg
  participant D as PostgreSQL
  C->>A: GET /health
  A-->>C: 200 process information
  C->>A: GET /ready
  A->>P: check()
  P->>D: SELECT 1
  alt query succeeds within deadline
    D-->>P: 1
    P-->>A: success
    A-->>C: 200 ready
  else failure or deadline
    A-->>C: 503 NOT_READY and request ID
  end
```

[ready.ts](../../apps/api/src/routes/ready.ts) races the check against a two-second timer and clears the timer afterward. A response deadline alone cannot cancel a query. The adapter also limits connection acquisition to 1 second, statement execution to 1.5 seconds and client query waiting to 1.75 seconds. These limits apply to the pool and may need tuning as application queries arrive. SELECT 1 does not check migrations, permissions on workflow tables or Redis.

[server.ts](../../apps/api/src/server.ts) stops accepting new requests before disconnecting the database. Closing the pool first could break work still in flight. The existing ten-second deadline now covers draining and database cleanup together. The process exits with failure on timeout.

## Practice and debugging

See the [fresh-clone instructions](../../README.md#local-postgresql-and-prisma) before using a development database. The following Fish commands validate and generate locally, run the isolated suite, then run the entire verification pipeline. The last command repeats the database suite.

```fish
pnpm db:validate
pnpm db:generate
pnpm test:db
pnpm verify:full
```

The [integration suite](../../packages/database/tests/integration.mjs) launches its own PostgreSQL 17 container on a random loopback port and verifies the generated database name and empty public schema before deploying. It ignores an externally supplied target URL. It removes only its container, whose data directory uses tmpfs. If Docker is unavailable, pnpm verify still covers settings, HTTP responses, deadlines, compilation and the existing tests.

- **Cannot find @flowforge/config/node.json** occurred because the database workspace did not yet declare its local config dependency. Install workspace dependencies before generating.
- **Empty migration output** occurred when the schema engine lacked a datasource for the offline comparison. Supplying a nonconnecting placeholder to the diff process fixed it. Inspect generated SQL even after a zero exit status.
- **P2002** means a unique constraint rejected a duplicate. Check which field combination must be unique.
- **P2003** indicates a foreign key problem. Check the parent ID and deletion order.
- **503 with healthy Docker** can mean invalid credentials, an unavailable port or exhausted connections. Check pnpm db:status and the configured target without printing secrets. Editing a Compose password after first initialization does not rotate a stored password.
- **Missing generated client** usually means pnpm db:generate has not run in this checkout. Avoid editing generated files.

## Interview practice

1. **Why PostgreSQL here?** Foreign keys and transactions protect relationships while JSONB stores a complete graph. _Follow-up_ Which constraints would you lose by storing everything as one document?
2. **What does Prisma generate?** A client and TypeScript types derived from the schema. SQL migrations remain a separate step.
3. **Why use a supplied text ID for User?** Better Auth can supply string IDs without a separate identity mapping.
4. **What is a primary key?** A required unique row identifier. Each snapshot has its own UUID.
5. **What is a foreign key?** It requires an existing parent. A workflow must point to an existing user.
6. **Does an owner foreign key authorize a request?** No. A future route must compare the authenticated identity with ownership. _Follow-up_ Where would you apply the owner filter?
7. **Why keep name on Workflow?** Renaming editable metadata should not rewrite the stored graph.
8. **Why a composite unique index?** Version numbers repeat across workflows but cannot repeat inside one workflow.
9. **How does the owner index help?** It groups rows by owner in descending edit order. _Follow-up_ What would EXPLAIN show on an almost empty table?
10. **Why avoid indexing every JSON field?** Extra indexes consume space and write time without serving an identified query.
11. **What does the JSONB check enforce?** An object with nodes and edges arrays. Graph validity needs additional application logic.
12. **Why use a database trigger?** It prevents ordinary SQL clients and ORM operations from silently changing past snapshots.
13. **What does RESTRICT do here?** It blocks deleting a referenced parent. _Follow-up_ How might archiving work instead?
14. **What happens when a transaction throws?** Its writes roll back. The test verifies absence with a subsequent lookup.
15. **Why enforce uniqueness inside a transaction?** Two transactions might both observe absence. The unique index resolves conflicting writes.
16. **What is a pool?** A bounded set of reusable connections. Five per process means four such processes could use twenty.
17. **Why separate readiness from liveness?** A database outage can prevent useful work while the process remains healthy. Restarting a healthy API may add load.
18. **Why combine an HTTP timer with driver timeouts?** The timer bounds the response while driver settings bound underlying work. _Follow-up_ Does Promise.race cancel its losing promise?
19. **Why replay migrations in an empty database?** It catches missing history and custom SQL problems hidden by manually prepared environments.
20. **How do you test safely?** Generate a new test database in a dedicated container, confirm its identity and remove only that container afterward.
21. **How is seeding idempotent?** An existing fixture ID or email causes a skip, preserving any edits.
22. **What should an execution reference?** The immutable WorkflowVersion ID. A live workflow pointer alone could select a later graph.

### Think independently

- If two requests save version 4 simultaneously, what can the database guarantee and what decision remains for the API?
- If a migration was never applied but SELECT 1 works, which checks would detect the problem?

### Exercise

In the isolated suite add a test creating two workflows with the same name under one owner. Give each a first version and query both by owner ID. Assert distinct workflow IDs and exactly one snapshot per workflow. Run pnpm test:db. Explain why a unique workflow name would change product behavior.

## References

[Better Auth core schema](https://better-auth.com/docs/concepts/database) · [Prisma 7 guide](https://www.prisma.io/docs/orm/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7) · [Prisma generators](https://www.prisma.io/docs/orm/prisma-schema/overview/generators) · [Migration workflows](https://www.prisma.io/docs/orm/prisma-migrate/workflows/development-and-production) · [PostgreSQL driver settings](https://node-postgres.com/apis/client)
