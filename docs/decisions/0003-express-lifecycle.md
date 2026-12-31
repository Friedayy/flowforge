# 0003 • Separate the Express app from the listening process

Accepted in Phase 1. A module that starts listening when imported would make route tests compete for a fixed port and register process-wide signal handlers. Instead, createApp receives validated configuration and a logger. It returns an Express request handler. Only the entry point calls startServer, which owns the Node HTTP server. Supertest can exercise middleware on a temporary listener, while real process checks cover port conflicts and shutdown. We keep node:test because the existing runner handles both suites.

Use explicit .ts imports for Node 26 during development. TypeScript rewrites those extensions to .js for the emitted ESM build. This avoids a separate loader. The compiler still has to check source independently.

For the local API, bind to loopback, require one exact browser origin, and limit traffic in process. A shared limiter needs more infrastructure and is unnecessary for a single development instance. A future proxy or multi-instance deployment must revisit client IP trust and shared limits. Log only selected fields. This avoids maintaining a list of sensitive request fields but provides less detail when debugging a failure.
