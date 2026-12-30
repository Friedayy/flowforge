# Phase 0 • Foundation

## What we built and why

This is the starting point. Imagine editing a shared data type and having to remember which of three projects need checking. A workspace lets us check all consumers from one directory. Each application still has its own entry point. This costs a little configuration up front and makes shared changes visible immediately. See [the alternatives](../decisions/0001-workspace.md).

## Follow a request

```mermaid
sequenceDiagram
 participant B as Browser
 participant N as Next.js
 participant P as RootLayout and Home
 B->>N: GET / on 127.0.0.1 port 3000
 N->>P: Render app/page.tsx inside app/layout.tsx in development
 P-->>N: React content
 N-->>B: HTTP 200 HTML and asset references
 B->>N: Request CSS and framework assets
```

In production the build pre-renders this route. Home describes the screen and Mark draws the repeated SVG logo. RootLayout supplies the document language, metadata and global CSS. The status is static text confirming the page loaded. It cannot detect a later outage. The diagram is illustrative and hidden from screen readers. No API or database call occurs.

## Read the files in this order

1. pnpm-workspace.yaml matches apps/* and packages/*. Each directory has a private package.json. The root scripts select apps for development and recursively run checks where scripts exist. The lockfile records exact resolutions. A frozen install fails if a manifest change needs a lockfile update.
2. In apps/api/package.json, `"@flowforge/config": "workspace:*"` tells pnpm to resolve this package locally. Without that guarantee a package name could resolve to a registry. The config package exports two JSON files. The five remaining shared packages deliberately expose nothing yet.
3. apps/api/tsconfig.json extends @flowforge/config/node.json, which extends base.json. NodeNext follows Node module rules. The web config instead lets Next bundle imports and converts JSX through the React toolchain. skipLibCheck saves work on declaration files at the cost of potentially missing incompatible library declarations.
4. apps/api/src/index.ts and apps/worker/src/index.ts print structured JSON. Node strips simple type annotations for development. Running code this way does not check types. The build uses tsc to emit JavaScript into each dist directory. next typegen generates route types before the web compiler check.
5. tests/foundation.test.mjs asks the TypeScript compiler for each effective configuration. Reading just the base file would miss an app overriding strict. It starts the two programs in separate processes and checks their output. It also checks the template password stays empty.
6. compose.yaml declares services, loopback port mappings, persistent volumes and probes. The first port belongs to the host and the second to the container. PostgreSQL uses pg_isready. Redis uses redis-cli ping. These probes cannot prove a migration ran or a user can access the right records.

### A type error you can predict

```ts
const names: string[] = [];
const first = names[0];
console.log(first?.toUpperCase() ?? 'No name');
```

With noUncheckedIndexedAccess, first is string or undefined. The optional chain only calls the method for a present value. The fallback handles absence. strict enables checks such as strictNullChecks. exactOptionalPropertyTypes distinguishes a missing property from explicitly assigning undefined. None of these validates untrusted JSON at runtime. That is why we will add Zod at the request boundary.

### Why each tool exists

| Tool                                                       | Job here                                                                       | Without it                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| pnpm                                                       | Links packages and locks the dependency graph                                  | We would need another workspace manager or manual coordination. |
| next                                                       | Routes, builds and serves the web app                                          | We would need separate routing and build setup.                 |
| react and react-dom                                        | Describe components and render them for the web                                | We would need a different rendering layer.                      |
| typescript and @types/node, @types/react, @types/react-dom | Check our code against library declarations                                    | Incorrect calls could reach runtime unnoticed.                  |
| eslint, typescript-eslint and @next/eslint-plugin-next     | Parse typed source and check patterns, restricted imports and Next conventions | A type-correct forbidden import could slip through.             |
| prettier                                                   | Rewrites layout consistently                                                   | Contributors would need to enforce style manually.              |
| node:test and node:assert                                  | Built-in test runner and assertions                                            | The same checks would otherwise be manual.                      |
| Docker Compose                                             | Describes local service versions, networking and persistence                   | Each developer would configure services separately.             |

The direct Next plugin omits the extra React Hooks and accessibility rules bundled in the full Next preset. Revisit those before interactive UI work. Plain CSS avoids a design system dependency for a single static screen.

## Commands and debugging

See [Fish setup](../../README.md). Inspection used pwd, ls -la, git status --short --branch, cat /etc/os-release, df -h . and version checks. npm view exposed peer dependency ranges. pnpm install generated the lockfile. The following checks reproduce the main development loop after setup.

```fish
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm dev:web
```

In a second terminal request just the response status. This checks that the server answers on the expected port.

```fish
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/
```

- Unknown command pnpm means the shell cannot locate the executable. Restore the session PATH from README.
- A peer dependency warning means a plugin expects its host within a version range. Compare npm view output with the installed version before changing the lockfile.
- EADDRINUSE means the requested address is occupied. Identify the listener or select another port. A failed ss query alone says nothing about port availability.
- A missing Docker socket means the client cannot reach an engine. Check docker info before debugging service YAML. Use docker compose config --quiet to avoid echoing secrets.
- A failed frozen install after a deliberate dependency edit calls for pnpm install and a review of the lockfile diff. Avoid deleting the lockfile to silence errors.

## Interview practice

1. **Why use a monorepo?** One change can update a shared contract and all its consumers. The cost is wider impact from shared changes. _Follow-up_ How would you prevent importing a database client into web?
2. **Why keep a lockfile if versions are pinned?** Direct pins do not pin every dependency further down the graph. The lockfile records those resolutions. _Follow-up_ What does frozen installation reject?
3. **Why run tsc if Node runs TypeScript?** Node removes supported annotations. The compiler checks relationships between types and catches invalid calls. _Follow-up_ Can either prove an incoming JSON body is valid?
4. **What does 127.0.0.1:5432:5432 mean?** Docker publishes container port 5432 on the host loopback interface at port 5432. _Follow-up_ What changes if only the middle number changes?
5. **Why separate configuration checks and health checks?** Parsing checks whether Compose can interpret a definition. Health checks ask a running process to respond. _Follow-up_ Could pg_isready succeed while an application query fails?

### Think independently

- If the frontend returns 200 and Redis is stopped, what can you conclude about FlowForge?
- If the engine imported Express request objects, what would a worker or a unit test have to provide?

### Exercise

Extend the existing compiler settings test in tests/foundation.test.mjs to check exactOptionalPropertyTypes for every app. Run pnpm test. Temporarily override this option to false only in the worker tsconfig, predict which test fails and verify it. Restore the worker setting by removing your override. Keep the new assertion and run pnpm verify. Explain why testing the merged configuration matters.

## References

[Workspace protocol](https://pnpm.io/10.x/workspaces) · [Node TypeScript support](https://nodejs.org/api/typescript.html) · [TypeScript strict](https://www.typescriptlang.org/tsconfig/strict.html) · [Next installation](https://nextjs.org/docs/app/getting-started/installation) · [Next lint plugin](https://nextjs.org/docs/app/api-reference/config/eslint) · [Compose readiness](https://docs.docker.com/compose/how-tos/startup-order/) · [Docker port publication](https://docs.docker.com/engine/network/port-publishing/)
