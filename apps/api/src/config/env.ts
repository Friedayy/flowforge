import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  API_PORT: z
    .string()
    .regex(/^[0-9]+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(65535))
    .prefault('4000'),
  WEB_ORIGIN: z
    .string()
    .refine((value) => {
      if (!URL.canParse(value)) return false;
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) && url.origin === value;
    })
    .default('http://127.0.0.1:3000'),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'])
    .default('info'),
});

export type Config = z.infer<typeof schema>;

const hints = {
  NODE_ENV: 'development, test or production',
  API_PORT: 'integer from 1 to 65535',
  WEB_ORIGIN: 'canonical HTTP(S) origin without a path or trailing slash',
  LOG_LEVEL: 'trace, debug, info, warn, error, fatal or silent',
};

export function parseConfig(input: NodeJS.ProcessEnv): Config {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issues = result.error.issues.map(({ path }) => {
    const key = path[0] as keyof typeof hints;
    return key + ' must be ' + hints[key];
  });
  throw new Error('Invalid API configuration. ' + issues.join('. '));
}

export function loadConfig(): Config {
  let local = {};
  try {
    local = parseEnv(
      readFileSync(new URL('../../../../.env', import.meta.url), 'utf8'),
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
      throw new Error('Cannot read the root .env file');
  }
  return parseConfig({ ...local, ...process.env });
}
