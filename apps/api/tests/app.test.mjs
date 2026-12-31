import assert from 'node:assert/strict';
import test from 'node:test';
import { pino } from 'pino';
import request from 'supertest';
import { createApp } from '../src/app.ts';
import { parseConfig } from '../src/config/env.ts';

const config = parseConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
const app = createApp(config);

test('health reports process liveness only', async () => {
  const { body } = await request(app)
    .get('/health')
    .expect(200)
    .expect('Content-Type', /json/);
  assert.deepEqual(body.data, {
    service: 'flowforge-api',
    status: 'ok',
    timestamp: new Date(body.data.timestamp).toISOString(),
    uptimeSeconds: body.data.uptimeSeconds,
  });
  assert.equal(typeof body.data.uptimeSeconds, 'number');
  assert.ok(body.data.uptimeSeconds >= 0);
});

test('v1 status identifies the API contract', async () => {
  await request(app)
    .get('/api/v1/status')
    .expect(200, {
      data: { service: 'flowforge-api', status: 'ok', version: 'v1' },
    });
});

test('request IDs are generated per request, ignoring supplied IDs', async () => {
  const ids = await Promise.all(
    [1, 2].map(async () => {
      const { headers } = await request(app)
        .get('/health')
        .set('X-Request-ID', 'client-input')
        .expect(200);
      return headers['x-request-id'];
    }),
  );
  for (const id of ids) assert.match(id, /^[a-f0-9-]{36}$/);
  assert.notEqual(ids[0], ids[1]);
});

test('unknown paths return a correlated JSON error', async () => {
  const { body, headers } = await request(app)
    .get('/missing?token=private')
    .expect(404);
  assert.deepEqual(body, {
    error: { code: 'NOT_FOUND', message: 'Route not found' },
    requestId: headers['x-request-id'],
  });
});

test('allowed origin gets CORS permission and can read request IDs', async () => {
  await request(app)
    .get('/health')
    .set('Origin', config.WEB_ORIGIN)
    .expect(200)
    .expect('Access-Control-Allow-Origin', config.WEB_ORIGIN)
    .expect('Access-Control-Expose-Headers', 'X-Request-ID');
});

test('preflight only advertises supported read methods', async () => {
  await request(app)
    .options('/health')
    .set('Origin', config.WEB_ORIGIN)
    .set('Access-Control-Request-Method', 'GET')
    .expect(204)
    .expect('Access-Control-Allow-Methods', 'GET,HEAD');
});

test('disallowed origin gets no browser permission', async () => {
  const { headers, body } = await request(app)
    .get('/health')
    .set('Origin', 'https://untrusted.example')
    .expect(403);
  assert.equal(headers['access-control-allow-origin'], undefined);
  assert.equal(body.error.code, 'ORIGIN_DENIED');
});

test('Helmet sets defensive headers even on errors', async () => {
  const { headers } = await request(app)
    .get('/missing')
    .expect('X-Content-Type-Options', 'nosniff')
    .expect('X-Frame-Options', 'SAMEORIGIN')
    .expect(404);
  assert.equal(headers['x-powered-by'], undefined);
});

test('malformed JSON fails before route matching', async () => {
  const { body } = await request(app)
    .post('/missing')
    .type('json')
    .send('{"private":')
    .expect(400);
  assert.equal(body.error.code, 'INVALID_JSON');
  assert.ok(!JSON.stringify(body).includes('private'));
});

test('JSON is bounded at 64 KiB', async () => {
  const { body } = await request(app)
    .post('/missing')
    .send({ value: 'x'.repeat(65536) })
    .expect(413);
  assert.equal(body.error.code, 'BODY_TOO_LARGE');
});

test('compressed bodies are refused', async () => {
  await request(app)
    .post('/missing')
    .set('Content-Encoding', 'gzip')
    .send({ value: 1 })
    .expect(415);
});

test('production failures hide internal messages and stacks', async (t) => {
  const production = createApp({ ...config, NODE_ENV: 'production' });
  t.mock.method(process, 'uptime', () => {
    throw new Error('private detail');
  });
  const { body, headers } = await request(production)
    .get('/health')
    .expect(500);
  assert.deepEqual(body, {
    error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    requestId: headers['x-request-id'],
  });
});

test('structured logs correlate requests without user data', async () => {
  const output = [];
  const logger = pino({ base: null }, { write: (line) => output.push(line) });
  const { headers } = await request(createApp(config, logger))
    .post('/private?token=private')
    .set('Authorization', 'Bearer private')
    .set('Cookie', 'sid=private')
    .send({ password: 'private' })
    .expect(404);
  assert.equal(output.length, 1);
  assert.ok(!output[0].includes('private'));
  const log = JSON.parse(output[0]);
  assert.equal(log.requestId, headers['x-request-id']);
  assert.equal(log.status, 404);
  assert.equal(log.method, 'POST');
  assert.equal(typeof log.durationMs, 'number');
});

test('each application has an independent request budget', async () => {
  const limited = createApp(config);
  for (let i = 0; i < 120; i++)
    await request(limited).get('/health').expect(200);
  const { body } = await request(limited)
    .get('/health')
    .expect(429)
    .expect('Retry-After', /^[0-9]+$/);
  assert.equal(body.error.code, 'RATE_LIMITED');
  await request(app).get('/health').expect(200);
});
