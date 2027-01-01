# FlowForge

Visual workflow automation platform in development. Phase 2 adds a PostgreSQL and Prisma workspace to the Next.js landing screen and Express 5 API. The worker still prints one placeholder message and exits. Liveness and API status work offline. Readiness requires a PostgreSQL connection.

## Run from the repository root in Fish

Use Node 26 LTS with npm. This checkout used Node 26.15.0. If pnpm 10.34.10 is missing, these lines install it under the ignored .tools folder and add it to the current Fish session only. In a new shell repeat the second line.

```fish
npm install --prefix .tools --ignore-scripts --no-audit --no-fund pnpm@10.34.10
set -gx PATH "$PWD/.tools/node_modules/.bin" $PATH
```

Install the locked dependencies, generate Prisma Client and compile the database package before launching the apps. For database readiness, complete the PostgreSQL steps below before starting the API. Visit [the local page](http://127.0.0.1:3000). Ctrl+C stops development.

```fish
pnpm install --frozen-lockfile
pnpm db:generate
pnpm dev
```

Use `pnpm dev:web`, `pnpm dev:api` or `pnpm dev:worker` individually. Run `pnpm format` to rewrite formatting. Run `pnpm verify` to check formatting, lint, types, tests and all four builds. Each step is also available separately as `format:check`, `lint`, `typecheck`, `test` and `build` with pnpm.

## Express API

Start the API alone with `pnpm dev:api`. Use a second Fish terminal for these read-only requests. The first checks process liveness. The second shows the v1 contract and the allowed browser origin. The last returns a JSON 404. Each response has an X-Request-ID header.

```fish
curl -i http://127.0.0.1:4000/health
curl -i -H 'Origin: http://127.0.0.1:3000' http://127.0.0.1:4000/api/v1/status
curl -i http://127.0.0.1:4000/missing
```

Settings are optional. Shell variables override the root .env, then defaults apply. Leave existing database values intact. Restart after changes. An explicitly empty setting is invalid.

| Setting    | Default               | Accepted values                                 |
| ---------- | --------------------- | ----------------------------------------------- |
| NODE_ENV   | development           | development, test, production                   |
| API_PORT   | 4000                  | Decimal integer 1–65535                         |
| WEB_ORIGIN | http://127.0.0.1:3000 | One canonical HTTP(S) origin, no trailing slash |
| LOG_LEVEL  | info                  | trace, debug, info, warn, error, fatal, silent  |

Use `env API_PORT=4100 pnpm dev:api` for a temporary alternate port. Ctrl+C begins a single shutdown with a ten-second deadline. GET /ready checks PostgreSQL with a two-second deadline. It returns 503 if unconfigured or unavailable. JSON is limited to 64 KiB and requests reaching the limiter share a per-IP budget of 120 per minute. See the [Phase 1 lesson](docs/learning/phase-01-backend.md) for failure examples.

## Local PostgreSQL and Prisma

After install and generation, use a running Docker engine and Compose plugin. On first setup this Fish block creates a private .env with a random local password only if the file is absent. Keep it out of source control. Check configuration without printing values, start both containers and wait for health checks.

```fish
if not test -e .env
    node -e "const fs=require('node:fs'); fs.writeFileSync('.env',fs.readFileSync('.env.example','utf8').replace('POSTGRES_PASSWORD=', 'POSTGRES_PASSWORD='+crypto.randomUUID()),{flag:'wx',mode:0o600})"
end
pnpm infra:check
pnpm infra:up
docker compose ps
pnpm db:validate
pnpm db:migrate
pnpm db:status
pnpm dev:api
```

In another Fish terminal run `curl -i http://127.0.0.1:4000/ready`. A 200 proves that PostgreSQL answered SELECT 1. Check migration currency separately with `pnpm db:status`. Redis is optional here. To run just PostgreSQL use `docker compose up -d --wait postgres` instead of infra:up.

The API and Prisma commands reuse the root POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB and POSTGRES_PORT values. Keep local credentials in one place. The code percent-encodes the separate values. An optional DATABASE_URL takes precedence over these settings for API and CLI connections. Supply an already encoded direct PostgreSQL URL with user, password, host and database, without query options or fragments. Compose itself still uses POSTGRES_* settings. Never paste connection strings into commands, logs or Git. Restart the API after changing settings.

| Root command     | Purpose                                                                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| pnpm db:generate | Regenerate ignored TypeScript and build the database package. Repeat after schema or database source changes.                                                      |
| pnpm db:validate | Validate the Prisma schema without contacting a database.                                                                                                          |
| pnpm db:migrate  | Apply reviewed migration files using migrate deploy. Inspect the intended target before running.                                                                   |
| pnpm db:status   | Check migration history on the selected database.                                                                                                                  |
| pnpm db:seed     | Optionally add one fictional development draft. Requires local development, default flowforge database and no URL override. Existing identity matches are skipped. |
| pnpm db:studio   | Launch the interactive database editor on port 5555. Use only with trusted development data.                                                                       |
| pnpm verify      | Generate, format-check, lint, type-check, test and build without a running database.                                                                               |
| pnpm test:db     | Replay migrations and run integration tests in an isolated temporary PostgreSQL 17 Docker container.                                                               |
| pnpm verify:full | Run normal verification and the isolated suite. Requires Docker and the postgres:17-alpine image or network access to pull it.                                     |

The database suite generates its own credentials and database name and uses a random loopback port with memory-backed storage. It does not reset the selected development database. See the [Phase 2 lesson](docs/learning/phase-02-database.md) and [schema decision](docs/decisions/0004-postgresql.md).

Use `pnpm infra:down` to stop and remove containers while retaining the named volumes. PostgreSQL initializes its password on first volume creation. Editing .env later does not rotate it. Host ports default to 5432 and 6379 on loopback. Redis has no authentication here. Use only on a trusted development machine. Other local processes and containers on the same network can reach it.

## Project guide

Start with [progress](docs/progress.md), [Phase 0 lesson](docs/learning/phase-00-foundation.md) and [interview practice](docs/interview-preparation.md). See [architecture](docs/architecture.md), [decisions](docs/decisions/0001-workspace.md), [roadmap](docs/roadmap.md), [glossary](docs/glossary.md) and [working agreement](AGENTS.md).
