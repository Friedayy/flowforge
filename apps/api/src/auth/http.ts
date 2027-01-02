import { fromNodeHeaders, toNodeHandler } from 'better-auth/node';
import type {
  Express,
  RequestHandler,
  Response as ExpressResponse,
} from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { Config } from '../config/env.ts';
import { fail } from '../middleware/http.ts';
import { googleEnabled, type Auth, type Identity } from './service.ts';

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).max(128),
});
const registration = credentials.extend({
  name: z.string().trim().min(1).max(80),
});
const unavailable = () =>
  Response.json(
    { code: 'AUTH_UNAVAILABLE', message: 'Authentication unavailable' },
    { status: 503 },
  );
const invalid = () =>
  Response.json(
    { code: 'INVALID_INPUT', message: 'Invalid authentication request' },
    { status: 400 },
  );

export function googleRedirect(web: string, destination: string | null) {
  return destination === web + '/dashboard'
    ? destination
    : web + '/login?oauth=error';
}

// Restrict the browser surface and keep Better Auth's token-bearing JSON server-side.
function browserHandler(auth: Auth, config: Config) {
  return toNodeHandler(async (request) => {
    const url = new URL(request.url);
    const path = url.pathname.slice('/api/auth'.length);
    const callback = path === '/callback/google' && googleEnabled(config);
    if (request.method === 'POST') {
      if (
        ![
          '/sign-in/email',
          '/sign-up/email',
          '/sign-in/social',
          '/sign-out',
          '/revoke-sessions',
        ].includes(path)
      )
        return invalid();
      if (!request.headers.get('content-type')?.startsWith('application/json'))
        return invalid();
      const input: unknown = await request.json().catch(() => null);
      if (!input || typeof input !== 'object' || Array.isArray(input))
        return invalid();
      let body: unknown = {};
      if (path === '/sign-in/social') {
        if (
          !googleEnabled(config) ||
          !z.object({ provider: z.literal('google') }).safeParse(input).success
        )
          return invalid();
        body = {
          provider: 'google',
          callbackURL: config.WEB_ORIGIN + '/dashboard',
          errorCallbackURL: config.WEB_ORIGIN + '/login?oauth=error',
        };
      } else if (path.endsWith('/email')) {
        const result = (
          path === '/sign-up/email' ? registration : credentials
        ).safeParse(input);
        if (!result.success) return invalid();
        body = result.data;
      }
      const headers = new Headers(request.headers);
      headers.delete('content-length');
      request = new Request(url.origin + url.pathname, {
        headers,
        method: 'POST',
        body: JSON.stringify(body),
      });
    } else if (
      request.method !== 'GET' ||
      (!callback && path !== '/get-session')
    )
      return invalid();
    try {
      const result = await auth.handler(request);
      if (callback) {
        const destination = result.headers.get('location');
        const headers = new Headers(result.headers);
        headers.set('location', googleRedirect(config.WEB_ORIGIN, destination));
        headers.delete('content-length');
        return new Response(null, { status: 302, headers });
      }
      if (result.status >= 500) return unavailable();
      // Better Auth clears the browser cookie even if deleting its row failed.
      // Confirm invalidation with the original signed cookie before reporting success.
      if (
        path === '/sign-out' &&
        result.ok &&
        (await auth.api.getSession({
          headers: request.headers,
          query: { disableRefresh: true },
        }))
      )
        return unavailable();
      if (!result.headers.get('content-type')?.includes('application/json'))
        return result;
      const data: unknown = await result.json();
      if (data && typeof data === 'object') {
        if ('token' in data) delete data.token;
        if (
          'session' in data &&
          data.session &&
          typeof data.session === 'object' &&
          'token' in data.session
        )
          delete data.session.token;
      }
      const headers = new Headers(result.headers);
      headers.delete('content-length');
      return Response.json(data, { status: result.status, headers });
    } catch {
      if (callback)
        return Response.redirect(googleRedirect(config.WEB_ORIGIN, null), 302);
      return unavailable();
    }
  });
}

export function requireSession(
  auth: Auth | undefined,
  run: (identity: Identity, res: ExpressResponse) => Promise<void> | void,
): RequestHandler {
  return async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (!auth)
      return fail(res, 503, 'AUTH_UNAVAILABLE', 'Authentication unavailable');
    let session;
    try {
      const result = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
        returnHeaders: true,
      });
      for (const cookie of result.headers.getSetCookie())
        res.append('Set-Cookie', cookie);
      session = result.response;
    } catch {
      return fail(res, 503, 'AUTH_UNAVAILABLE', 'Authentication unavailable');
    }
    if (!session) return fail(res, 401, 'UNAUTHORIZED', 'Sign in required');
    await run(session, res);
  };
}

export function mountAuth(app: Express, config: Config, auth?: Auth) {
  app.get(
    '/api/v1/me',
    requireSession(auth, ({ user }, res) => {
      const { id, name, email, emailVerified, image } = user;
      res.json({ data: { id, name, email, emailVerified, image } });
    }),
  );
  app.get('/api/v1/auth-options', (_req, res) => {
    res
      .set('Cache-Control', 'no-store')
      .json({ data: { google: !!auth && googleEnabled(config) } });
  });
  const handler = auth ? browserHandler(auth, config) : undefined;
  app.use(
    ['/api/auth/sign-in', '/api/auth/sign-up'],
    rateLimit({
      limit: 12,
      windowMs: 60_000,
      legacyHeaders: false,
      standardHeaders: 'draft-8',
      handler: (_req, res) =>
        fail(res, 429, 'RATE_LIMITED', 'Too many requests'),
    }),
  );
  app.all('/api/auth/*splat', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.method === 'POST') {
      if (req.get('origin') !== config.WEB_ORIGIN)
        return fail(res, 403, 'ORIGIN_DENIED', 'Origin is not allowed');
      if (
        !req.get('content-length') ||
        Number(req.get('content-length')) > 16384
      )
        return fail(res, 413, 'BODY_TOO_LARGE', 'Invalid body size');
    }
    if (!handler)
      return fail(res, 503, 'AUTH_UNAVAILABLE', 'Authentication unavailable');
    await handler(req, res);
  });
}
