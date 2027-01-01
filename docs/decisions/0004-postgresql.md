# 0004 • PostgreSQL ownership and immutable workflow snapshots

Accepted in Phase 2. The minimum useful relational example connects a future sign-in identity to owned metadata and a frozen definition. The database workspace is the only Prisma dependency of the API. Use one adapter-owned pg pool per process. A client per request could multiply open connections. A process-global singleton would couple tests to the first URL. Instead, createDatabase is a factory called once by startServer. It returns a typed client, a connectivity check and an idempotent disconnect.

## Tables and trade-offs

- User maps to the lowercase user table with the [Better Auth core fields](https://better-auth.com/docs/concepts/database). A supplied string ID accepts library-generated identifiers. No password or separate identity table. In Phase 3 compare the installed adapter's generated schema before adding Session, Account and Verification. Define email normalization then. The current unique index compares exact stored values.
- Workflow has a Prisma-generated UUID, required owner and editable name. Listing one owner's workflows by latest edit motivates the ownerId and descending updatedAt index. Names may repeat. Owner updates must be authorized by future application logic. A foreign key alone only verifies existence.
- WorkflowVersion has a stable UUID and positive number unique within its workflow. The unique index also serves queries by workflowId and latest number. PostgreSQL stores the entire graph in JSONB. This avoids a table for each node variant. There is no graph search yet to justify a JSON index. A custom CHECK requires arrays named nodes and edges. Full runtime graph validation belongs at the future write boundary.
- A PostgreSQL trigger blocks row updates and deletes even outside Prisma. Both foreign keys restrict parent changes and removal. An unreferenced record can be deleted. A workflow with snapshots will need an archive or an explicitly reviewed retention policy. Privileged DDL or TRUNCATE is outside this protection. The development role is privileged. Use least-privilege roles before deployment.
- Timestamp fields use millisecond precision with time zone. Prisma maintains updatedAt on mutable records. Direct SQL writers must update it themselves. Creating a version does not touch the parent automatically. Save both in one transaction when implementing workflow edits.

## Deferred relationships

An Execution will reference one WorkflowVersion by required UUID with restricted deletion. New edits insert a new version. The run does not follow a latest-version pointer. Execution statuses will be QUEUED, RUNNING, SUCCESS, FAILED and CANCELLED. NodeExecution will belong to one execution and may also be SKIPPED. Decide per-node attempt uniqueness with retries. Completion times and bounded errors may be absent before a run finishes. No execution tables, status enums, login flow or CRUD routes are required today.

## Migration policy

Generate SQL from the schema, review changes, add database-only rules by hand, test the actual files against empty PostgreSQL, then deploy reviewed migrations. Prisma schema generation alone cannot reproduce the trigger and checks. Do not edit an applied migration, reset local data or replace history with db push.
