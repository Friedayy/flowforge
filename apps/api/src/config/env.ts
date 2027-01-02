import {
  databaseUrl,
  readEnvironment,
  validDatabaseUrl,
} from '@flowforge/database';
import { z } from 'zod';

const origin = z.string().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return ['https:', 'http:'].includes(url.protocol) && url.origin === value;
});
const optionalProviderValue = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();
const schema = z.object({
  BETTER_AUTH_URL: origin.optional(),
  BETTER_AUTH_SECRET: z.string().trim().min(32).optional(),
  GOOGLE_CLIENT_ID: optionalProviderValue,
  GOOGLE_CLIENT_SECRET: optionalProviderValue,
  DATABASE_URL: z.string().refine(validDatabaseUrl).optional(),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  API_PORT: z
    .string()
    .regex(/^[0-9]+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(65535))
    .prefault('4000'),
  WEB_ORIGIN: origin.default('http://127.0.0.1:3000'),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'])
    .default('info'),
});

export type Config = z.infer<typeof schema>;

const hints = {
  BETTER_AUTH_SECRET: 'at least 32 random characters',
  BETTER_AUTH_URL: 'a canonical HTTP(S) origin',
  GOOGLE_CLIENT_ID: 'a nonempty provider ID',
  GOOGLE_CLIENT_SECRET: 'a nonempty provider secret',
  DATABASE_URL: 'a valid PostgreSQL URL',
  NODE_ENV: 'development, test or production',
  API_PORT: 'integer from 1 to 65535',
  WEB_ORIGIN: 'canonical HTTP(S) origin without a path or trailing slash',
  LOG_LEVEL: 'trace, debug, info, warn, error, fatal or silent',
};

export function parseConfig(input: NodeJS.ProcessEnv): Config {
  const result = schema.safeParse(input);
  if (result.success) {
    const config = result.data;
    if (
      config.NODE_ENV === 'production' &&
      config.BETTER_AUTH_URL &&
      (!config.BETTER_AUTH_URL.startsWith('https:') ||
        !config.WEB_ORIGIN.startsWith('https:'))
    )
      throw new Error('Production authentication requires HTTPS origins');
    return config;
  }
  const issues = result.error.issues.map(({ path }) => {
    const key = path[0] as keyof typeof hints;
    return key + ' must be ' + hints[key];
  });
  throw new Error('Invalid API configuration. ' + issues.join('. '));
}

export function loadConfig(): Config {
  const env = readEnvironment();
  const url = databaseUrl(env);
  return parseConfig(url ? { ...env, DATABASE_URL: url } : env);
}
