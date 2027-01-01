import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { createDatabase, databaseUrl } from '../dist/index.js';
import { seed } from '../dist/seed.js';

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
function userData() {
  const id = randomUUID();
  return { id, name: 'Test', email: id + '@example.invalid' };
}
const definition = {
  nodes: [{ id: 'one', config: { value: '✓', nested: [true, null, 3] } }],
  edges: [],
};

before(async () => {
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
  for (const action of ['migrate', 'status']) {
    execFileSync(process.execPath, ['scripts/cli.mjs', action], {
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        DATABASE_URL: url,
        NODE_ENV: 'test',
      },
      timeout: 30000,
      stdio: 'pipe',
    });
  }
});

after(async () => {
  try {
    await db?.disconnect();
  } finally {
    if (container && /^[0-9a-f]{64}$/.test(container))
      docker('rm', '--force', container);
  }
});

test('fresh migration applied once and recorded as finished', async () => {
  const rows =
    await client.$queryRaw`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL`;
  assert.deepEqual(rows, [{ migration_name: '20270101000000_foundation' }]);
});

test('client connects and reuses the adapter for probes', async () => {
  await db.check();
  await db.check();
  assert.equal(db.client, client);
});

test('create, lookup, update and delete an unreferenced record', async () => {
  const owner = userData();
  const row = await client.user.create({ data: owner });
  assert.equal(row.image, null);
  assert.equal(row.emailVerified, false);
  await client.user.update({
    where: { id: owner.id },
    data: { name: 'Changed' },
  });
  const found = await client.user.findUniqueOrThrow({
    where: { email: owner.email },
  });
  assert.equal(found.name, 'Changed');
  assert.ok(found.updatedAt >= row.createdAt);
  await client.user.delete({ where: { id: owner.id } });
  assert.equal(await client.user.findUnique({ where: { id: owner.id } }), null);
});

async function fixture() {
  const user = await client.user.create({
    data: {
      ...userData(),
      workflows: {
        create: {
          name: 'Example',
          versions: { create: { number: 1, definition } },
        },
      },
    },
    include: { workflows: { include: { versions: true } } },
  });
  return { user, version: user.workflows[0].versions[0] };
}

test('primary key and required owner are enforced by PostgreSQL', async () => {
  const { user } = await fixture();
  await assert.rejects(
    client.user.create({ data: { ...userData(), id: user.id } }),
    { code: 'P2002' },
  );
  await assert.rejects(
    client.$executeRaw`INSERT INTO "Workflow" (id,name) VALUES (gen_random_uuid(),'Unowned')`,
    /23502|not-null/i,
  );
});

test('nested creation and related lookup preserve JSONB', async () => {
  const { user } = await fixture();
  const result = await client.user.findUniqueOrThrow({
    where: { id: user.id },
    include: { workflows: { include: { versions: true } } },
  });
  assert.deepEqual(result.workflows[0].versions[0].definition, definition);
});

test('email and per-workflow version numbers are unique', async () => {
  const {
    user: owner,
    version: { workflowId },
  } = await fixture();
  await assert.rejects(
    client.user.create({ data: { ...userData(), email: owner.email } }),
    { code: 'P2002' },
  );

  await assert.rejects(
    client.workflowVersion.create({
      data: { workflowId, number: 1, definition },
    }),
    { code: 'P2002' },
  );
  await client.workflowVersion.create({
    data: { workflowId, number: 2, definition },
  });
  await client.workflow.create({
    data: {
      name: 'Second',
      ownerId: owner.id,
      versions: { create: { number: 1, definition } },
    },
  });
});

test('foreign keys reject orphan records and deleting referenced parents', async () => {
  const {
    user: owner,
    version: { workflowId },
  } = await fixture();
  await assert.rejects(
    client.workflow.create({ data: { name: 'Orphan', ownerId: 'missing' } }),
    { code: 'P2003' },
  );
  await assert.rejects(
    client.workflowVersion.create({
      data: { workflowId: randomUUID(), number: 1, definition },
    }),
    { code: 'P2003' },
  );
  await assert.rejects(client.user.delete({ where: { id: owner.id } }), {
    code: 'P2003',
  });

  await assert.rejects(client.workflow.delete({ where: { id: workflowId } }), {
    code: 'P2003',
  });
});

test('invalid numbers and malformed graph envelopes fail checks', async () => {
  const {
    version: { workflowId },
  } = await fixture();
  for (const data of [
    { number: 0, definition },
    { number: 3, definition: { nodes: [] } },
    { number: 4, definition: { nodes: {}, edges: [] } },
  ]) {
    await assert.rejects(
      client.workflowVersion.create({ data: { ...data, workflowId } }),
      /constraint|23514/i,
    );
  }
});

test('SQL trigger rejects version edits and removal while metadata remains editable', async () => {
  const { version } = await fixture();
  const where = { id: version.id };
  await assert.rejects(
    client.workflowVersion.update({
      where,
      data: { definition: { nodes: [], edges: [] } },
    }),
    /immutable|23514/i,
  );
  await assert.rejects(
    client.workflowVersion.delete({ where }),
    /immutable|23514/i,
  );
  await client.workflow.update({
    where: { id: version.workflowId },
    data: { name: 'Edited' },
  });
  assert.deepEqual(
    await client.workflowVersion.findUniqueOrThrow({ where }),
    version,
  );
});

test('failed transaction rolls back earlier writes', async () => {
  await assert.rejects(
    client.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          ...userData(),
          id: 'rolledback',
          email: 'rollback@example.invalid',
        },
      });
      throw new Error('intentional rollback');
    }),
    /intentional rollback/,
  );
  assert.equal(
    await client.user.findUnique({ where: { id: 'rolledback' } }),
    null,
  );
});

test('development seed is repeatable and leaves user edits intact', async () => {
  assert.equal(await seed(client), true);
  const where = { email: 'phase2-fixture@example.invalid' };
  await client.user.update({ where, data: { name: 'User edit' } });
  assert.equal(await seed(client), false);
  const result = await client.user.findUniqueOrThrow({
    where,
    include: { workflows: { include: { versions: true } } },
  });
  assert.equal(result.name, 'User edit');
  assert.equal(result.workflows.length, 1);
  assert.equal(result.workflows[0].versions.length, 1);
});

test(
  'live API probes PostgreSQL, sanitizes failed credentials and drains on SIGTERM',
  { timeout: 15000 },
  async () => {
    for (const connected of [true, false]) {
      const reservation = createServer().listen(0, '127.0.0.1');
      await once(reservation, 'listening');
      const port = reservation.address().port;
      await new Promise((resolve) => reservation.close(resolve));
      const target = new URL(url);
      if (!connected) target.password = randomUUID();
      const child = spawn(process.execPath, ['../../apps/api/src/index.ts'], {
        env: {
          NODE_ENV: 'production',
          API_PORT: String(port),
          DATABASE_URL: target.href,
          LOG_LEVEL: 'info',
          WEB_ORIGIN: 'http://127.0.0.1:3000',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 6000,
        killSignal: 'SIGKILL',
      });
      let logs = '';
      const exit = once(child, 'exit');
      child.stdout.on('data', (chunk) => {
        logs += chunk;
      });
      child.stderr.on('data', (chunk) => {
        logs += chunk;
      });
      try {
        for (let i = 0; i < 100 && !logs.includes('HTTP server listening'); i++)
          await wait(30);
        assert.ok(logs.includes('HTTP server listening'));
        const endpoint = 'http://127.0.0.1:' + port;
        const response = await fetch(endpoint + '/ready');
        assert.equal(response.status, connected ? 200 : 503);
        const body = await response.json();
        if (connected) assert.equal(body.data.status, 'ready');
        else
          assert.deepEqual(body, {
            error: { code: 'NOT_READY', message: 'Service unavailable' },
            requestId: response.headers.get('x-request-id'),
          });
        for (const path of ['/health', '/api/v1/status'])
          assert.equal((await fetch(endpoint + path)).status, 200);
      } finally {
        child.kill('SIGTERM');
      }
      assert.equal((await exit)[0], 0);
      assert.ok(logs.includes('HTTP server and database closed'));
      assert.ok(
        !logs.includes(target.password) &&
          !logs.includes(password) &&
          !logs.includes('postgresql://'),
      );
    }
  },
);

test('disconnect is idempotent and rejects further probes', async () => {
  const db = createDatabase(url);
  await db.check();
  const first = db.disconnect();
  assert.equal(first, db.disconnect());
  await first;
  await assert.rejects(db.check(), /closed/);
});
