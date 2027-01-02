import type { createDatabase } from '@flowforge/database';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import type { Config } from '../config/env.ts';

type Client = ReturnType<typeof createDatabase>['client'];
export function googleEnabled(config: Config) {
  return Boolean(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET);
}
export function createAuth(config: Config, client: Client) {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } =
    config;
  if (!config.BETTER_AUTH_SECRET)
    throw new Error('Missing authentication secret');
  return betterAuth({
    baseURL: config.BETTER_AUTH_URL ?? 'http://127.0.0.1:' + config.API_PORT,
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [config.WEB_ORIGIN],
    database: prismaAdapter(client, {
      provider: 'postgresql',
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      autoSignIn: false,
    },
    session: {
      expiresIn: 604800,
      updateAge: 86400,
      cookieCache: { enabled: false },
    },
    account: {
      accountLinking: {
        enabled: false,
        disableImplicitLinking: true,
        requireLocalEmailVerified: true,
      },
      encryptOAuthTokens: true,
    },
    socialProviders:
      clientId && clientSecret
        ? {
            google: {
              clientId,
              clientSecret,
              includeGrantedScopes: false,
              accessType: 'online',
            },
          }
        : {},
    advanced: {
      useSecureCookies: config.NODE_ENV === 'production',
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', path: '/' },
    },
    logger: { disabled: true },
    telemetry: { enabled: false },
    onAPIError: { errorURL: config.WEB_ORIGIN + '/login?oauth=error' },
    // The Express limiter uses the direct peer IP rather than forwarded browser headers.
    rateLimit: { enabled: false },
  });
}
export type Auth = ReturnType<typeof createAuth>;
export type Identity = Auth['$Infer']['Session'];

export function ownedWorkflow(client: Client, identity: Identity, id: string) {
  return client.workflow.findFirst({
    where: { id, ownerId: identity.user.id },
    select: { id: true, name: true },
  });
}
