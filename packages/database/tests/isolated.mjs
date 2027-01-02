import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createDatabase, databaseUrl } from '../dist/index.js';
export async function isolated(migrate = true) {
  // No caller-provided URL, database name, port or container ID is accepted.
  const name = 'flowforge_test_' + randomUUID().replaceAll('-', '');
  const password = randomUUID() + '@#%/?:+';
  const docker = (...args) =>
    execFileSync('docker', args, {
      env: { ...process.env, POSTGRES_PASSWORD: password },
      encoding: 'utf8',
      stdio: 'pipe',
      timeout: 90000,
    }).trim();
  let container;
  let url;
  let db;
  let client;
  async function start() {
    container = docker(
      'run',
      '--detach',
      '--tmpfs',
      '/var/lib/postgresql/data',
      '--publish',
      '127.0.0.1::5432',
      '--env',
      'POSTGRES_PASSWORD',
      '--env',
      'POSTGRES_DB=' + name,
      'postgres:17-alpine',
    );
    assert.match(container, /^[0-9a-f]{64}$/);
    for (let i = 0; i < 100; i++) {
      try {
        docker(
          'exec',
          container,
          'pg_isready',
          '-h',
          '127.0.0.1',
          '-U',
          'postgres',
          '-d',
          name,
        );
        break;
      } catch {
        await wait(200);
      }
    }
    const port = docker('port', container, '5432/tcp').match(
      /^127\.0\.0\.1:(\d+)$/,
    )?.[1];
    assert.ok(port);
    url = databaseUrl({
      POSTGRES_USER: 'postgres',
      POSTGRES_PASSWORD: password,
      POSTGRES_DB: name,
      POSTGRES_PORT: port,
    });
    db = createDatabase(url);
    client = db.client;
    const [target] =
      await client.$queryRaw`SELECT current_database() AS name, (SELECT count(*)::int FROM information_schema.tables WHERE table_schema='public') AS tables`;
    assert.equal(target.name, name);
    assert.equal(target.tables, 0);
    if (!migrate) return;
    for (const action of ['migrate', 'status']) {
      execFileSync(process.execPath, ['scripts/cli.mjs', action], {
        cwd: new URL('../', import.meta.url),
        env: {
          PATH:
            fileURLToPath(new URL('../node_modules/.bin', import.meta.url)) +
            ':' +
            process.env.PATH,
          HOME: process.env.HOME,
          DATABASE_URL: url,
          NODE_ENV: 'test',
        },
        timeout: 30000,
        stdio: 'pipe',
      });
    }
  }
  async function close() {
    try {
      await db?.disconnect();
    } finally {
      if (container && /^[0-9a-f]{64}$/.test(container))
        docker('rm', '--force', container);
    }
  }
  try {
    await start();
    return { client, db, url, password, close };
  } catch (error) {
    await close();
    throw error;
  }
}
