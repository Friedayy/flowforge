# Phase 3 • Authentication and authorization

Start with [the setup instructions](../../README.md#authentication). Phase 2 established that a workflow has an existing owner. A foreign key cannot tell us who is using the browser today. In Phase 3 we first prove identity, then use that identity to decide access.

## The boundary

**Authentication** answers “Who is making this request?” **Authorization** asks “Can this identity perform this action on this record?” Login addresses the first question. Authorization must still happen on every protected operation.

[createAuth](../../apps/api/src/auth/service.ts) receives the Prisma client created by [startServer](../../apps/api/src/server.ts). It uses the official adapter exported by better-auth/adapters/prisma. No second client, pool or Next.js auth backend is needed. The app factory accepts a configured auth instance so tests can swap in a disposable database.

| Tool                | How we use it and why                                                                                                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| better-auth 1.7.32  | Server, official adapter export and React client. The library handles passwords, cookie signatures, session records and provider callbacks. Hand-rolling these features would add security-critical code. |
| auth 1.7.32 CLI     | Used locally to generate a separate schema for comparison. It is not a runtime requirement.                                                                                                               |
| lucide-react 1.98.0 | Consistent form, workflow and account icons without an image service.                                                                                                                                     |
| geist 1.10.0        | Locally bundled typeface with no remote font request during the page load.                                                                                                                                |
| playwright 1.66.1   | Drives a real browser, which applies cookie, origin, keyboard and layout rules that HTTP-only tests cannot demonstrate.                                                                                   |

### Middleware order

[app.ts](../../apps/api/src/app.ts) assigns a request ID and registers the log hook. Helmet sets defensive headers. Exact origin checks, CORS and an IP budget precede the auth boundary. [mountAuth](../../apps/api/src/auth/http.ts) mounts the Express 5 wildcard /api/auth/*splat before express.json. Better Auth's Node adapter needs the incoming stream. Reading the stream twice could leave the second consumer without a body.

The wrapper permits selected paths, requires JSON POSTs with the exact web origin and a declared length of at most 16 KiB, and validates fields with Zod. It hands a sanitized Request to Better Auth. This drops claims such as role, ownerId and user-controlled redirects. A normal API JSON request continues to the existing 64 KiB parser.

| Method and path                | Purpose                                              |
| ------------------------------ | ---------------------------------------------------- |
| POST /api/auth/sign-up/email   | Register with name, email and password               |
| POST /api/auth/sign-in/email   | Verify credentials and set the signed session cookie |
| GET /api/auth/get-session      | Restore session details with token removed           |
| POST /api/auth/sign-out        | Invalidate this session                              |
| POST /api/auth/revoke-sessions | Invalidate all sessions belonging to this user       |
| POST /api/auth/sign-in/social  | Start configured Google sign-in                      |
| GET /api/auth/callback/google  | Handle Google's browser return                       |
| GET /api/v1/auth-options       | Return the Google availability flag                  |
| GET /api/v1/me                 | Require a session and return a safe profile          |

## Registering

```mermaid
sequenceDiagram
 participant U as Signup form
 participant E as Express
 participant B as Better Auth
 participant P as PostgreSQL
 U->>E: POST sign-up/email
 E->>B: Validated name, normalized email, password
 B->>P: Look up email
 alt New address
 B->>B: Salt and hash password
 B->>P: Create user and credential account
 else Existing address
 B->>B: Perform password hash work and construct generic result
 end
 B-->>E: Registration response
 E-->>U: Continue to login without session token
```

Better Auth's default scrypt password hashing uses a per-password salt. Two users choosing identical passwords should have different stored hashes. The salt can be stored alongside the hash. It prevents straightforward reuse of precomputed results across users. Password verification uses the library's verifier. Encryption is reversible with the key, while sign-in only needs to verify a candidate. Never log either the password or hash. See the [official security guide](https://better-auth.com/docs/reference/security).

Our server accepts 12–128 characters and preserves password whitespace. Email operations trim and lowercase input. An additional unique index on lower(btrim(email)) protects ordinary case and surrounding-space variants at the SQL level. No dot removal or provider-specific alias merging. The migration preserves existing values. Review any pre-existing noncanonical email before granting login. An address without an Account is not proof that a particular person may claim that User.

autoSignIn is false. New and duplicate registrations both lead to the same sign-in step. Returning a live session for new addresses only would reveal registration status. Wrong-password and unknown-account attempts return the same credential failure. These measures reduce enumeration without claiming that every timing signal is identical.

## Login and sessions

```mermaid
sequenceDiagram
 participant W as Login form
 participant B as Better Auth in Express
 participant P as PostgreSQL
 W->>B: Email and password with trusted Origin
 B->>P: Read user and credential account
 B->>B: Verify candidate password
 alt Valid
 B->>P: Create independent session
 B-->>W: Set-Cookie and filtered JSON
 W->>W: Navigate to dashboard
 else Invalid
 B-->>W: Generic credential failure
 end
```

The [React client](../../apps/web/app/auth-client.ts) uses credentials include. [AuthForm](../../apps/web/app/auth-form.tsx) calls signUp.email, signIn.email or signIn.social. The browser handles Set-Cookie. Better Auth may also include a token in JSON. The Express wrapper removes token and session.token before the browser receives the body. Unused token and account-management endpoints are outside the allowlist.

- **HttpOnly** excludes the cookie from document.cookie. A malicious script could still make requests from the page, so this alone does not prevent XSS.
- **Secure** requires HTTPS in production. Local loopback HTTP uses a development cookie.
- **SameSite=Lax** permits typical top-level return navigation for Google and limits cross-site cookie sending. Our production design expects same-site web and API origins.
- **Host-only, path /** means no parent-domain sharing. Cookie scope does not distinguish ports. Keep the host spelling 127.0.0.1 consistent on both ports. Only run trusted local services.
- **Lifetime** starts at seven days. When the renewal threshold of one day has elapsed, an eligible session lookup can extend expiry. The protected handler forwards refreshed Set-Cookie headers. Expired rows fail validation even before housekeeping removes them.

```mermaid
sequenceDiagram
 participant D as Dashboard
 participant E as requireSession
 participant B as Better Auth
 participant P as PostgreSQL
 D->>E: GET /api/v1/me with browser cookie
 E->>B: getSession with original headers
 B->>P: Check session and expiry
 alt Live session
 B-->>E: Typed user, session and renewal headers
 E-->>D: Private no-store profile
 else Invalid or expired
 E-->>D: 401 and redirect to login
 else Database failure
 E-->>D: 503 with no protected data
 end
```

Every login creates an independent device session. signOut removes the current row. Better Auth can clear a cookie even when storage failed, so the boundary checks that the old cookie no longer resolves before reporting success. revokeSessions removes the user's device sessions. A replay of a revoked cookie fails on the next check because cookie caching is disabled. Already completed responses cannot be recalled. The dashboard rechecks on focus and restoration, and same-origin tabs receive a refresh notification without any token.

A signed JWT can encode claims verifiable without a database lookup. Without a revocation store, those claims can remain usable until expiry. Database sessions make immediate revocation straightforward at the cost of a lookup and dependence on storage. Pooling limits the number of connections, not the number of distinct users.

## CORS, CSRF and failures

CORS determines whether another origin may read a response in a browser. Credentialed access requires an explicit origin and allow-credentials. Authentication preflights advertise GET and POST with Content-Type. Public read paths retain GET and HEAD. A preflight is not a login.

CSRF tricks a browser into sending an unwanted action with existing cookies. Checking the exact Origin for auth POSTs, requiring JSON, SameSite cookies and Better Auth's native checks provide overlapping defenses. An OAuth return is a top-level GET with state validation, not a general exemption for unsafe requests. A script outside the browser can set Origin, so the server still verifies identity.

Sign-in and registration share an Express budget of 12 requests per IP per minute inside the broader 120 per minute budget. The process uses the direct peer address. This replaces the library rate counter and keeps CSRF checks enabled. A deployment behind a proxy needs a reviewed trust policy and a shared rate store for multiple replicas.

Application errors include an error code and request ID. Authentication responses retain the library's client-compatible shape, with credential filtering and generic failures. The default library logger is disabled. Pino's completion hook logs method, route pattern, ID, status and duration. Never add bodies, raw URLs, authorization headers or cookies to it. A 401 means no valid session, 403 can mean rejected origin, 429 means wait for the budget to reset, and 503 means identity could not be checked. The dashboard redirects only on 401 and offers retry after service failure.

## Google identity

OAuth 2.0 delegates limited access. OpenID Connect adds a standardized identity layer, including an ID token. Better Auth handles state, proof key exchange and the code exchange. The browser starts a redirect and the API handles the return. The application requests the Google provider's identity defaults openid, email and profile with online access. It drops caller-supplied scopes and disables inclusion of previously granted scopes. This does not authorize Gmail, Drive or any automation.

```mermaid
sequenceDiagram
 participant W as Web
 participant E as Express and Better Auth
 participant G as Google
 participant P as PostgreSQL
 W->>E: POST sign-in/social with google
 E-->>W: Authorization URL and state handling
 W->>G: Identity consent
 G-->>E: Callback with code and state or cancellation
 alt Successful provider validation
 E->>G: Exchange code and obtain identity
 E->>P: Resolve provider account and create session
 E-->>W: Cookie and dashboard redirect
 else Cancellation, conflict or failure
 E-->>W: Fixed login error destination
 end
```

The URL destinations are server-selected. No URL supplied by the browser becomes an arbitrary redirect. Existing Google accounts use their provider ID pair. Implicit and explicit linking are disabled. A matching but unlinked email is a conflict, not a reason to join two identities. The adapter enables Better Auth's OAuth token encryption option. Protect the entire account table and secret. General-purpose credential storage is outside Phase 3.

See [Google setup](../../README.md#optional-google-login). No credentials were available for a real consent check. Test success, refusal, return sign-in and same-email conflict manually when configured. No real emails were sent. Before adding verification or password recovery, configure Better Auth's native delivery callbacks with a trusted sender, test a private mail sink and expiry, and add only the reviewed routes. Never return email action tokens to the public client.

## Schema and upgrade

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

The installed CLI generated a separate schema for comparison. The User scalar fields matched Phase 2. We preserved text IDs, timestamptz precision, the original email constraint and workflow relationships. Session.token is unique. Account's providerId and accountId are unique together. Both tables index userId for per-user lookups and cascade if a user can be deleted. Workflow ownership still restricts user deletion. Verification is a separate expiring record indexed by identifier. It has no invented user foreign key.

Read [the new migration](../../packages/database/prisma/migrations/20270102000000_auth/migration.sql). The fresh chain uses Prisma deploy. A separate upgrade test applies the original SQL, inserts a linked owner, workflow and snapshot, applies the second SQL and verifies the complete nested record, immutability and email uniqueness. Both use isolated temporary PostgreSQL.

## Protected resources

```mermaid
flowchart TD
 A[Request with workflow ID] --> B{Valid session?}
 B -->|No| C[401 or 503]
 B -->|Yes| D[Use identity.user.id as ownerId]
 D --> E[Find workflow matching both IDs]
 E -->|No match| F[404]
 E -->|Match| G[Return selected fields]
```

The core of [ownedWorkflow](../../apps/api/src/auth/service.ts) is deliberately small.

```ts
return client.workflow.findFirst({
  where: { id, ownerId: identity.user.id },
  select: { id: true, name: true },
});
```

The primary key narrows this lookup to at most one row. The owner predicate evaluates within that same SQL statement. A client-supplied owner field is irrelevant. The integration test mounts a test-only route to demonstrate the 404 policy. No workflow API is published. Future updates must include ownerId in the write predicate, since ownership could change after an earlier read. A future team model could add membership rows and permissions checked alongside ownership. Building roles today would add unused policy.

The Next.js dashboard initially renders a loading shell and fetches /me. Anyone can download that shell or bypass browser navigation with another client. Only the Express authorization boundary can protect the data. A 200 response includes the selected profile and no session object. The sidebar changes between overview and account in the same page.

## Local experiments and debugging

After [starting the project](../../README.md#authentication), use two independent browser profiles to sign into one fictional account. Sign out in one profile. Refresh the other and predict what will happen. Repeat with sign out all devices. In the Network panel inspect status codes and cache headers only. Never share headers or screenshots that contain cookies.

Run the isolated tests from the repository root in Fish. The first targets auth, the second runs regular verification plus all integration suites, and the last launches temporary servers for browser checks. Stop local servers on 3000 and 4000 before the browser command.

```fish
pnpm test:auth
pnpm verify:full
pnpm test:browser
```

- If a browser receives 403, compare the exact browser origin, including port, with WEB_ORIGIN. Check that credentials are included.
- If sign-in succeeds but refresh fails, check cookie flags, consistent hostnames and the /me status. Confirm migration status with pnpm db:status. Do not print credentials.
- If the API starts but returns 503, check availability, migration history, the presence of the server secret and HTTPS configuration. Do not reuse development secrets in production.
- The first browser assertion matched both the Next route announcer and the form alert. Scoping the locator to form makes the assertion specific to the visible validation message.
- Screenshot captures disable animation for reproducibility. Test reduced motion separately. A successful browser run is not a performance benchmark.

## Interview practice

1. **What is authentication?** Verifying a claimed identity, here through credentials or a configured provider.
2. **What is authorization?** Deciding if that identity may perform an operation on an object. _Follow-up_ Can a valid session access every workflow?
3. **Why reuse Prisma?** The existing API owns the client and its connection budget. A second pool would consume additional connections.
4. **Why separate Account from User?** Profile data and provider-specific sign-in records have different responsibilities.
5. **Why salt passwords?** Random salts prevent two equal passwords from sharing a reusable hash computation.
6. **Why use library password verification?** Better Auth manages the hash format, salt and verification logic consistently.
7. **Why disable automatic registration login?** Both new and duplicate signups can finish with the same sign-in instruction.
8. **What does the extra email index enforce?** The database rejects lowercased, space-trimmed collisions across writers.
9. **What happens when session expiry passes?** The session lookup fails and the client must authenticate again.
10. **What is rolling renewal?** An eligible lookup after one day can extend the seven-day expiry and refresh the cookie.
11. **Why forward Set-Cookie on /me?** Renewal can update the server record and browser lifetime together.
12. **Why disable cookie caching?** Revoked sessions must fail on the next protected request. _Follow-up_ What database cost follows?
13. **Why remove JSON tokens?** HttpOnly cannot protect a second copy in a response body accessible to JavaScript.
14. **What does SameSite=Lax do?** It limits cross-site cookie attachment while permitting typical top-level GET navigation.
15. **Are different ports separate cookie scopes?** No. They are separate origins for CORS but cookies are not isolated by port.
16. **What is CSRF?** An attacker induces the browser to send an unwanted authenticated operation.
17. **Why is CORS insufficient?** It governs browser response access. It is not a server identity check.
18. **Why mount the Node handler first?** It must read the request stream before the global JSON parser consumes it.
19. **What does sign out all devices change?** The library deletes the current user's sessions. Other users retain theirs.
20. **Why prefer 404 for inaccessible resources?** It gives the same result for another user's workflow and an absent workflow.
21. **Why combine ID and owner in SQL?** It excludes unauthorized rows at retrieval time. _Follow-up_ How would you protect an update?
22. **Why are Google login permissions limited?** Identity scopes identify the user. Reading email would require separate consent.
23. **What does OAuth state protect?** It associates the callback with a browser-initiated flow and helps prevent forged callbacks.
24. **Why refuse implicit account linking?** An email string alone does not establish control of both identities.
25. **What happens during a database outage?** Protected requests fail closed while process liveness can still return 200.
26. **Why test in a browser too?** A server test cannot prove the browser actually stores, sends and hides the right cookie.
27. **What changes with multiple API replicas?** They need consistent secret management and a coordinated rate limit policy. _Follow-up_ What would a reverse proxy change?

### Think independently

- What happens if the database removes a session while the user's dashboard is already open? Distinguish existing screen contents from the next authorized read.
- If an account has an unverified email and a Google user presents the same address, what proof should a future linking flow require?

### Coding exercise

Add an integration test with two users. Create two sessions for user A and one for B. Revoke all A sessions. Assert that both A cookies fail and B still gets the correct /me profile. Reuse the isolated fixture and never log cookie values.

## References

[Express integration](https://better-auth.com/docs/integrations/express) · [Prisma adapter](https://better-auth.com/docs/adapters/prisma) · [Sessions](https://better-auth.com/docs/concepts/session-management) · [Account linking](https://better-auth.com/docs/concepts/users-accounts) · [Google provider](https://better-auth.com/docs/authentication/google)
