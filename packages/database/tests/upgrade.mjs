import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { isolated } from './isolated.mjs';
const migration = (name) =>
  readFileSync(
    new URL('../prisma/migrations/' + name + '/migration.sql', import.meta.url),
    'utf8',
  );
test('populated Phase 2 upgrade preserves ownership, snapshots and SQL guards', async (t) => {
  const fixture = await isolated(false);
  t.after(() => fixture.close());
  const sql = new pg.Client({ connectionString: fixture.url });
  await sql.connect();
  try {
    await sql.query(migration('20270101000000_foundation'));
    const client = fixture.client;
    const user = await client.user.create({
      data: {
        id: 'old-user',
        name: 'Example',
        email: 'prior@example.invalid',
        workflows: {
          create: {
            name: 'Preserved',
            versions: {
              create: { number: 1, definition: { nodes: [], edges: [] } },
            },
          },
        },
      },
      include: { workflows: { include: { versions: true } } },
    });
    await sql.query(migration('20270102000000_auth'));
    assert.deepEqual(
      await client.user.findUnique({
        where: { id: user.id },
        include: { workflows: { include: { versions: true } } },
      }),
      user,
    );
    await assert.rejects(sql.query('UPDATE "WorkflowVersion" SET number=2'), {
      code: '23514',
    });
    await assert.rejects(
      sql.query('INSERT INTO "user" (id,name,email) VALUES ($1,$2,$3)', [
        'other',
        'Other',
        user.email.toUpperCase(),
      ]),
      { code: '23505' },
    );
  } finally {
    await sql.end();
  }
});
