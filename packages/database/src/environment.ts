import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export function readEnvironment(): NodeJS.ProcessEnv {
  try {
    const local = parseEnv(
      readFileSync(new URL('../../../.env', import.meta.url), 'utf8'),
    );
    return { ...local, ...process.env };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return process.env;
    throw new Error('Cannot read the root .env file');
  }
}

export function validDatabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      ['postgres:', 'postgresql:'].includes(url.protocol) &&
      Boolean(url.hostname && url.username && url.password) &&
      /^\/[^/]+$/.test(url.pathname) &&
      !url.hash &&
      !url.search &&
      url.port !== '0' &&
      !/\s|%(?![\da-f]{2})/i.test(value) &&
      Boolean(decodeURIComponent(url.username + url.password + url.pathname))
    );
  } catch {
    return false;
  }
}

export function databaseUrl(env: NodeJS.ProcessEnv): string | undefined {
  const {
    DATABASE_URL,
    POSTGRES_USER,
    POSTGRES_PASSWORD,
    POSTGRES_DB,
    POSTGRES_PORT = '5432',
  } = env;
  if (DATABASE_URL !== undefined) {
    if (!validDatabaseUrl(DATABASE_URL))
      throw new Error('Invalid DATABASE_URL');
    return DATABASE_URL;
  }
  if (!POSTGRES_USER && !POSTGRES_DB && !POSTGRES_PASSWORD) return undefined;
  if (
    !POSTGRES_USER ||
    !POSTGRES_PASSWORD ||
    !POSTGRES_DB ||
    !/^\d+$/.test(POSTGRES_PORT)
  )
    throw new Error('Check the PostgreSQL settings');
  const url =
    'postgresql://' +
    encodeURIComponent(POSTGRES_USER) +
    ':' +
    encodeURIComponent(POSTGRES_PASSWORD) +
    '@127.0.0.1:' +
    POSTGRES_PORT +
    '/' +
    encodeURIComponent(POSTGRES_DB);
  if (!validDatabaseUrl(url)) throw new Error('Invalid PostgreSQL settings');
  return url;
}
