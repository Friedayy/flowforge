# FlowForge

Visual workflow automation platform in development. Phase 0 serves a local Next.js landing screen. The API and worker print one JSON message each and exit. No database or provider account is needed to view the page.

## Run from the repository root in Fish

Use Node 26 LTS with npm. This checkout used Node 26.15.0. If pnpm 10.34.10 is missing, these lines install it under the ignored .tools folder and add it to the current Fish session only. In a new shell repeat the second line.

```fish
npm install --prefix .tools --ignore-scripts --no-audit --no-fund pnpm@10.34.10
set -gx PATH "$PWD/.tools/node_modules/.bin" $PATH
```

Install exactly the locked dependencies, then launch the apps. Visit [the local page](http://127.0.0.1:3000). Ctrl+C stops development.

```fish
pnpm install --frozen-lockfile
pnpm dev
```

Use `pnpm dev:web`, `pnpm dev:api` or `pnpm dev:worker` individually. Run `pnpm format` to rewrite formatting. Run `pnpm verify` to check formatting, lint, types, tests and all three builds. Each step is also available separately as `format:check`, `lint`, `typecheck`, `test` and `build` with pnpm.

## Optional infrastructure

Requires a running Docker engine and Compose plugin. On first setup this Fish block creates a private .env with a random local password only if the file is absent. Keep it out of source control. Check configuration without printing values, start both containers and wait for health checks.

```fish
if not test -e .env
    node -e "const fs=require('node:fs'); fs.writeFileSync('.env',fs.readFileSync('.env.example','utf8').replace('POSTGRES_PASSWORD=', 'POSTGRES_PASSWORD='+crypto.randomUUID()),{flag:'wx',mode:0o600})"
end
pnpm infra:check
pnpm infra:up
docker compose ps
```

Use `pnpm infra:down` to stop and remove containers while retaining the named volumes. PostgreSQL initializes its password on first volume creation. Editing .env later does not rotate it. Host ports default to 5432 and 6379 on loopback. Redis has no authentication here. Use only on a trusted development machine. Other local processes and containers on the same network can reach it.

## Project guide

Start with [progress](docs/progress.md), [Phase 0 lesson](docs/learning/phase-00-foundation.md) and [interview practice](docs/interview-preparation.md). See [architecture](docs/architecture.md), [decisions](docs/decisions/0001-workspace.md), [roadmap](docs/roadmap.md), [glossary](docs/glossary.md) and [working agreement](AGENTS.md).
