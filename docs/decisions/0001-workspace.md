# 0001 • One repository with independently runnable apps

Accepted in Phase 0. A single app would mix browser code, requests and slow jobs. Separate repositories would require coordinating published contracts across three builds. Use one private pnpm workspace, one lockfile and local package exports. This lets one change update producers and consumers together. A shared dependency or compiler change can break several apps, so verify them together. We defer build caching tools until builds justify them.

Use strict TypeScript as the shared baseline. Next needs bundler resolution and JSX, while Node needs native module semantics. Two profiles avoid imposing DOM globals on backend code. Node runs erasable TypeScript directly during development. The compiler checks types separately and produces JavaScript for server builds. This limits Node syntax to constructs that work without transformation.
