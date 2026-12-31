# Phase 1 • Express backend foundation

Phase 0 provided a runnable TypeScript placeholder. Now the API stays alive, receives requests and returns JSON. Start by tracing a single request through the source. Then try to predict what changes if the request fails.

## From a terminal to the server

From the repository root run `pnpm dev:api` in Fish. See [setup](../../README.md) if pnpm is missing. In a second terminal ask curl to show the headers as well as the body.

```fish
curl -i http://127.0.0.1:4000/api/v1/status
```

Look for HTTP 200, a JSON content type, X-Request-ID and this body.

```json
{ "data": { "service": "flowforge-api", "status": "ok", "version": "v1" } }
```

Find the same request ID in the API terminal. It connects what the client saw to what the server recorded. A second request gets another ID.

```mermaid
sequenceDiagram
 participant C as Client
 participant S as Node HTTP server
 participant A as Express app
 participant R as Status router
 C->>S: GET /api/v1/status
 S->>A: Request and response objects
 A->>A: ID, log hook, headers, origin, budget, JSON
 A->>R: Match method and path
 R-->>C: 200 with data and X-Request-ID
 A->>A: Record completion when the response closes
```

## Read the startup code

1. [index.ts](../../apps/api/src/index.ts) runs main. It loads configuration once. If validation fails, the process logs safe guidance, sets exit code 1 and returns before opening a port.
2. [config/env.ts](../../apps/api/src/config/env.ts) uses Node's parseEnv to read an optional root .env. A path relative to import.meta.url works from both src/config and dist/config. Shell settings take precedence. Zod returns only the four declared settings, so unrelated database credentials are excluded.
3. [server.ts](../../apps/api/src/server.ts) creates a Pino logger and passes the Express handler to Node.
4. [app.ts](../../apps/api/src/app.ts) creates the middleware chain. Importing it alone starts no listener. Each call creates an independent rate limit store.
5. [routes/status.ts](../../apps/api/src/routes/status.ts) describes two read routes. Health reports service, status, a UTC timestamp and process uptime in seconds. The v1 route identifies the API contract. Neither makes a database request.

An **Express application** is a function Node can call for each HTTP request. The **HTTP server** manages sockets and decides when to accept or close connections. The line connecting them is short.

```ts
const server = createServer(createApp(config, logger));
```

Putting listen inside app.ts would give imports a side effect. Tests could collide on a port and register multiple signal handlers. A factory keeps those concerns outside the request path.

### Configuration is runtime data

TypeScript checks code while developing. A user can still set API_PORT to text after compilation. The port rule inside the schema is equivalent to this chain.

```ts
const port = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(65535))
  .prefault('4000');
```

A missing value feeds the string 4000 through the same checks as an override. A blank string fails. Checking decimal digits before converting rules out values like 1e3. Zod's safeParse returns success or validation issues. We translate issues into field names and fixed hints. Printing rejected input could reveal a secret pasted into the wrong setting.

NODE_ENV accepts development, test or production. LOG_LEVEL selects the minimum Pino severity or silent. WEB_ORIGIN must match the canonical HTTP or HTTPS origin, including a non-default port. A URL containing a path, credentials or a trailing slash fails. See the [settings table](../../README.md#express-api).

## Middleware order

Middleware runs in registration order. Calling next() passes control forward. Sending a response ends that path. Passing an error to next or throwing in a handler selects error middleware.

| Step                   | Why it runs here                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- |
| Request ID and logging | Register before any early response so errors can be traced too.                                               |
| Helmet                 | Set defensive headers even for rejected requests.                                                             |
| Origin check and CORS  | Reject a supplied disallowed origin with 403. Advertise allowed browser access and answer preflight requests. |
| Rate limiter           | Bound requests reaching the parser to 120 per IP per minute. Excess requests receive 429.                     |
| JSON parser            | Reject malformed, unsupported or oversized JSON before route handlers consume it.                             |
| Status router          | Handle the two known GET paths.                                                                               |
| Fallback               | Return JSON 404 when no route handled the request.                                                            |
| Error handler          | Convert errors into safe JSON with a stable code and a request ID.                                            |

The steps are short-circuiting. An allowed preflight can finish with 204 before reaching the rate limiter. A rejected origin also finishes early. A malformed JSON body on an unknown path returns 400 because parsing runs before route matching.

### Browser rules and headers

An origin includes the scheme, host and port. The frontend on port 3000 and the API on port 4000 are different origins. CORS tells browsers which pages may read responses. Our policy separately rejects a supplied, mismatched Origin. A command-line client can omit Origin, so authorization will still be required for private resources. Only GET and HEAD are advertised for cross-origin reads. The policy exposes X-Request-ID to browser JavaScript.

Helmet sets headers such as X-Content-Type-Options with nosniff and removes X-Powered-By. It cannot decide who owns a workflow. The API binds to 127.0.0.1. A future deployment must review proxy trust, host binding and distributed rate limiting.

### JSON and centralized errors

[http.ts](../../apps/api/src/middleware/http.ts) has a shared fail function for expected failures and a four-argument handleError function for thrown or forwarded errors. Express recognizes error middleware by its four parameters. Express 5 also forwards rejected promises returned by handlers.

```ts
app.use(express.json({ limit: '64kb', inflate: false }));
app.use(statusRoutes);
app.use((_req, res) => fail(res, 404, 'NOT_FOUND', 'Route not found'));
app.use(handleError);
```

The parser targets JSON requests. With the default strict parser the top level must be an object or array. The 64 KiB limit is 65,536 bytes. Parsing work and memory generally grow with body size, so bounding input limits per-request work. This does not cap aggregate memory across all clients. Compressed JSON is refused. Future write routes will need separate Zod schemas for the shape and meaning of fields.

| HTTP | Example code         | Meaning                              |
| ---- | -------------------- | ------------------------------------ |
| 400  | INVALID_JSON         | JSON parsing failed                  |
| 403  | ORIGIN_DENIED        | Supplied origin did not match        |
| 404  | NOT_FOUND            | No matching route                    |
| 413  | BODY_TOO_LARGE       | JSON exceeds the budget              |
| 415  | UNSUPPORTED_ENCODING | Unsupported body encoding or charset |
| 429  | RATE_LIMITED         | Wait for the budget to reset         |
| 500  | INTERNAL_ERROR       | Unexpected internal failure          |

The error body has error.code, error.message and requestId. Messages are fixed strings in every environment. If headers have already been sent, another JSON response would be invalid. We forward a sanitized error so Express can close the interrupted response.

### Logging safely

logRequests generates a random UUID instead of trusting an incoming header. It records elapsed time with performance.now() and waits for the response close event before logging the outcome. Only selected fields are recorded. Unmatched URLs become the word unmatched. This keeps arbitrary paths, query parameters, request bodies, raw exceptions, cookies and authorization headers out of request logs. Incomplete responses use 499 internally as a log convention. No 499 response is sent to the disconnected client.

The trade-off is less diagnostic detail. Reproduce failures in a controlled test with the request ID and route. Avoid adding console logs of entire request objects. LOG_LEVEL=silent suppresses routine logs. Fatal startup errors still have a separate diagnostic path.

## Graceful shutdown

Ctrl+C normally sends SIGINT. A process manager often sends SIGTERM. Both signals share one shutdown function.

1. A closing flag makes repeated signals harmless.
2. server.close stops accepting new connections and allows active requests to finish.
3. A ten-second timer closes remaining HTTP connections and sets exit code 1 if draining stalls.
4. The close callback clears the timer. Calling unref prevents the timer itself from keeping an otherwise idle process alive.

A clean exit lets a client finish a request. A deadline prevents a stalled client from holding this HTTP server open indefinitely. Future database pools and workers will need their own shutdown logic. A startup bind error such as EADDRINUSE has a different cause. The server could not acquire its port, so it reports the code and port and exits unsuccessfully.

## Dependency decisions

| Package                                     | Use and cost of omission                                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| express 5.3.0                               | Routes and middleware. Bare Node would require our own dispatch and error plumbing.                                 |
| zod 4.6.7                                   | Runtime settings and inferred types. Handwritten checks could drift from TypeScript declarations.                   |
| pino 10.4.0                                 | Structured records and levels. Plain console output would require manual conventions for filtering and correlation. |
| helmet 9.0.0                                | Maintained header defaults. Otherwise we would have to track each header separately.                                |
| cors 2.8.6                                  | Sets browser permission and preflight headers. Manual responses can easily omit a required header.                  |
| express-rate-limit 8.7.6                    | Per-IP counters and reset headers. Custom code would need expiry and cleanup logic.                                 |
| supertest 7.3.2                             | Test-only HTTP assertions against an app. Otherwise each test would need to manage a listener and HTTP client.      |
| @types/express 5.0.6 and @types/cors 2.8.19 | Type declarations for middleware and handlers. Without them TypeScript would lack these library contracts.          |

Node already supplies the test runner, UUIDs, environment-file parser and HTTP server. The API tsconfig enables rewriteRelativeImportExtensions so Node can run source .ts imports directly and compiled ESM uses .js imports. No additional loader is needed.

## Integration testing and debugging

The [HTTP tests](../../apps/api/tests/app.test.mjs) exercise actual Express middleware with Supertest. It manages a temporary listener. A representative assertion is shown below.

```js
const { body } = await request(app)
  .post('/missing')
  .type('json')
  .send('{"private":')
  .expect(400);
assert.equal(body.error.code, 'INVALID_JSON');
```

A test temporarily makes process.uptime throw to exercise a real 500 response without adding a test-only route. The runner restores the method. A separate test captures Pino output to verify sensitive fields are absent. The [configuration tests](../../apps/api/tests/config.test.mjs) pass plain objects to parseConfig. The [startup tests](../../apps/api/tests/startup.test.mjs) start child processes, including one targeting an already occupied temporary port.

Use the first command for quick feedback and the second for the entire workspace. The third command deliberately demonstrates invalid configuration in a separate invocation. Expect a nonzero exit. It leaves the local .env unchanged.

```fish
pnpm test
pnpm verify
env API_PORT=invalid pnpm dev:api
```

With the API running on its default port, try a malformed body and a mismatched origin. Expect 400 and 403 respectively.

```fish
curl -i -H 'Content-Type: application/json' -d '{"broken":' http://127.0.0.1:4000/missing
curl -i -H 'Origin: http://localhost:3000' http://127.0.0.1:4000/health
```

- **EADDRINUSE** usually means another server already owns the port. Check existing terminals or try `env API_PORT=4100 pnpm dev:api`.
- **Unexpected 403** often means localhost was substituted for 127.0.0.1. Compare the complete Origin with WEB_ORIGIN.
- **Unexpected 404 during a parser test** can mean the Content-Type header was missing. The JSON parser skips other media types.
- **TS2345 during schema composition** occurred when the number coercion step declared an unknown input type after a string check. Explicit conversion aligned the pipeline.
- **Formatting failure** was resolved by rerunning Prettier on http.ts and checking the entire workspace again. Read the first failing step in verify because later steps may never run.

## Interview practice

1. **Why separate app and server?** The app handles requests. The server owns sockets and signals. Tests can import the former without occupying port 4000. _Follow-up_ What happens if two tests import a module that calls listen?
2. **Why is TypeScript insufficient for configuration?** Environment values arrive at runtime as strings. Zod checks them and returns typed output. _Follow-up_ What happens with an empty port?
3. **Why validate digits before Number?** Number accepts formats like scientific notation. The API requires decimal digits and a bounded integer.
4. **Why use a server-generated ID?** A caller could reuse or manipulate a supplied identifier. A new UUID links one response to one request log.
5. **Why register logging first?** Early rejections must also receive IDs and produce completion records. _Follow-up_ What happens if the socket closes early?
6. **What does health prove?** The process can handle a request and report its uptime. It says nothing about PostgreSQL or Redis.
7. **Why does a missing route need a handler?** Express reaches the end of matching middleware without throwing. A fallback gives clients a consistent JSON 404.
8. **How does Express select error middleware?** Its four parameters identify it as an error handler. A thrown error or rejected returned promise enters that path.
9. **How are 400 and 413 different?** One reports invalid input syntax here. The other reports that the JSON size budget was exceeded.
10. **Can CORS authenticate users?** No. Non-browser clients can omit Origin. Protected routes still need identity and ownership checks. _Follow-up_ Why do the two local ports count as different origins?
11. **What does Helmet contribute?** It applies defensive browser headers consistently, including on error responses.
12. **Why omit raw URLs from logs?** Paths and queries may carry user data or tokens. Matched route templates preserve useful context with less risk.
13. **What is the limitation of the rate limiter?** Each process maintains its own counters. Restarting clears them and multiple replicas have independent budgets. _Follow-up_ What changes behind a proxy?
14. **How does graceful shutdown stay bounded?** A guard prevents repeated shutdown and a timer closes connections still active after ten seconds.
15. **Why test startup separately from Supertest?** Supertest verifies handler behavior. It cannot establish that our entry point exits correctly on a real bind failure. _Follow-up_ How would you test SIGTERM with an active request?

### Think independently

- An unknown path receives a disallowed Origin and an oversized JSON body. Which status should the client see, and which steps are skipped?
- A user reports an error with a request ID. Which fields can you recover from the log, and which details have we intentionally excluded?

### Exercise

Add one integration test for a request to /health with Origin set to the literal string null. Assert 403, no Access-Control-Allow-Origin header, and equality between the body requestId and X-Request-ID. Explain how this differs from omitting Origin. Run pnpm test followed by pnpm verify.

## Official references

[Express error handling](https://expressjs.com/en/guide/error-handling.html) · [JSON parser errors](https://expressjs.com/en/resources/middleware/body-parser.html) · [CORS](https://expressjs.com/en/resources/middleware/cors.html) · [Helmet](https://helmetjs.github.io/) · [Rate limit configuration](https://express-rate-limit.mintlify.app/reference/configuration) · [Zod](https://zod.dev/basics) · [Pino](https://github.com/pinojs/pino/blob/main/docs/api.md) · [Node HTTP](https://nodejs.org/api/http.html) · [Supertest](https://github.com/forwardemail/supertest) · [TypeScript import extensions](https://www.typescriptlang.org/tsconfig/rewriteRelativeImportExtensions.html)
