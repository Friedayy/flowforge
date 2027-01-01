import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.ts';
import { parseConfig } from '../src/config/env.ts';

const config = parseConfig({ LOG_LEVEL: 'silent', NODE_ENV: 'production' });

test('readiness is independent of the two process routes', async () => {
  let calls = 0;
  const app = createApp(config, undefined, async () => {
    calls++;
  });
  await request(app).get('/health').expect(200);
  await request(app).get('/api/v1/status').expect(200);
  assert.equal(calls, 0);
  await request(app)
    .get('/ready')
    .expect('Cache-Control', 'no-store')
    .expect(200, { data: { status: 'ready' } });
  assert.equal(calls, 1);
});

test('unconfigured or rejected checks return a safe 503', async () => {
  for (const check of [
    undefined,
    async () => {
      throw new Error('sensitive internal message');
    },
  ]) {
    const { body, headers } = await request(createApp(config, undefined, check))
      .get('/ready')
      .expect(503);
    assert.deepEqual(body, {
      error: { code: 'NOT_READY', message: 'Service unavailable' },
      requestId: headers['x-request-id'],
    });
  }
});

test(
  'stalled database probe has a bounded response deadline',
  { timeout: 5000 },
  async () => {
    const app = createApp(config, undefined, () => new Promise(() => {}));
    await request(app).get('/ready').expect(503);
  },
);

test('invalid URL errors identify the setting without the input', () => {
  for (const value of [
    '',
    'sensitive-input',
    'file:///private',
    'postgresql://host/db',
  ]) {
    assert.throws(
      () => parseConfig({ DATABASE_URL: value }),
      (error) =>
        error.message.includes('DATABASE_URL') &&
        !error.message.includes('sensitive-input'),
    );
  }
});
