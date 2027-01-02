import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { pino } from 'pino';
import { isolated } from '../../../packages/database/tests/isolated.mjs';
import { createApp } from '../src/app.ts';
import { createAuth, ownedWorkflow } from '../src/auth/service.ts';
import { requireSession } from '../src/auth/http.ts';
import { parseConfig } from '../src/config/env.ts';
import express from 'express';
import { createDatabase } from '@flowforge/database';

const secret = randomBytes(48).toString('hex');
const password = randomUUID();
const email = () => randomUUID() + '@example.invalid';
const origin = 'http://127.0.0.1:3000';
const logs = [];
const logger = pino({ base: null }, { write: (line) => logs.push(line) });
let fixture, client;
before(async () => {
  fixture = await isolated();
  client = fixture.client;
});
after(() => fixture?.close());
function setup(production = false) {
  const config = parseConfig({
    NODE_ENV: production ? 'production' : 'test',
    BETTER_AUTH_SECRET: secret,
    WEB_ORIGIN: production ? 'https://web.example.invalid' : origin,
    BETTER_AUTH_URL: production ? 'https://api.example.invalid' : undefined,
  });
  const auth = createAuth(config, client);
  const app = createApp(config, logger, fixture.db.check, auth);
  const post = (path, data = {}, cookie = '') =>
    request(app)
      .post('/api/auth/' + path)
      .set('Origin', config.WEB_ORIGIN)
      .set('Cookie', cookie)
      .send(data);
  const register = (address) =>
    post('sign-up/email', {
      name: 'Fictional Owner',
      email: address,
      password,
    });
  const login = (address) =>
    post('sign-in/email', { email: address, password });
  const me = (cookie) => request(app).get('/api/v1/me').set('Cookie', cookie);
  return { app, auth, post, register, login, me };
}
const cookie = (r) => r.headers['set-cookie'][0].split(';')[0];
async function account() {
  const api = setup();
  const address = email();
  await api.register(address).expect(200);
  const result = await api.login(address).expect(200);
  return { ...api, address, id: result.body.user.id, key: cookie(result) };
}

test('registration normalizes, hashes and keeps duplicate responses generic', async () => {
  const { register } = setup(),
    address = email();
  for (const value of [' ' + address.toUpperCase() + ' ', address]) {
    const result = await register(value).expect(200);
    assert.ok(!('token' in result.body));
    assert.equal(result.body.user.email, address);
  }
  const user = await client.user.findUniqueOrThrow({
    where: { email: address },
    include: { accounts: true },
  });
  assert.equal(user.accounts.length, 1);
  assert.ok(
    user.accounts[0].password && user.accounts[0].password !== password,
  );
});
test('registration and login reject malformed or incomplete input', async () => {
  const { post } = setup();
  for (const path of ['sign-up/email', 'sign-in/email'])
    for (const fields of [
      {},
      { email: 'invalid', password },
      { email: email(), password: 'short' },
      { email: email(), password: 'x'.repeat(129) },
    ])
      await post(path, { name: 'Test', ...fields }).expect(400);
  await post('sign-up/email', { email: email(), password }).expect(400);
});
test('wrong password and unknown account share failure contract', async () => {
  const { post, address } = await account();
  const attempt = (email) =>
    post('sign-in/email', { email, password: randomUUID() }).expect(401);
  const a = await attempt(address),
    b = await attempt(email());
  assert.deepEqual(a.body, b.body);
});
test('session cookie, restoration and safe profile ignore browser identity claims', async () => {
  const { key, id, address, app, login } = await account();
  const result = await login(address);
  assert.match(result.headers['set-cookie'][0], /HttpOnly/i);
  assert.match(result.headers['set-cookie'][0], /SameSite=Lax/i);
  assert.ok(!('token' in result.body));
  const restored = await request(app)
    .get('/api/auth/get-session')
    .set('Cookie', key)
    .expect(200);
  assert.equal(restored.body.user.id, id);
  assert.ok(!('token' in restored.body.session));
  const profile = await request(app)
    .get('/api/v1/me?ownerId=other')
    .set('Cookie', key)
    .set('X-User-Id', 'other')
    .expect(200)
    .expect('Cache-Control', /private, no-store/);
  assert.deepEqual(profile.body.data, {
    id,
    name: 'Fictional Owner',
    email: address,
    emailVerified: false,
    image: null,
  });
  const row = await client.session.findFirstOrThrow({ where: { userId: id } });
  for (const sensitive of [secret, key, password, row.token])
    assert.ok(
      ![...logs, profile.text, result.text, restored.text]
        .join('')
        .includes(sensitive),
    );
});
test('missing, invalid and expired sessions cannot read a profile', async () => {
  const { me, key, id } = await account();
  await me('').expect(401);
  await me(key + 'bad').expect(401);
  await client.session.updateMany({
    where: { userId: id },
    data: { expiresAt: new Date(0) },
  });
  await me(key).expect(401);
});
test('renewal extends expiring sessions and forwards refreshed cookies', async () => {
  const { me, key, id } = await account();
  await client.session.updateMany({
    where: { userId: id },
    data: { expiresAt: new Date(Date.now() + 60000) },
  });
  const response = await me(key).expect(200);
  assert.ok(response.headers['set-cookie']);
  const row = await client.session.findFirstOrThrow({ where: { userId: id } });
  assert.ok(row.expiresAt.getTime() > Date.now() + 6 * 86400000);
});
test('current logout preserves other devices and all-device logout revokes immediately', async () => {
  const { key, me, address, login, post, id } = await account();
  const other = cookie(await login(address).expect(200));
  await post('sign-out', {}, key).expect(200);
  await me(key).expect(401);
  await me(other).expect(200);
  const third = cookie(await login(address));
  await post('revoke-sessions', {}, other).expect(200);
  await me(other).expect(401);
  await me(third).expect(401);
  assert.equal(await client.session.count({ where: { userId: id } }), 0);
});
test('two sessions can only retrieve their own workflow through the typed boundary', async () => {
  const a = await account(),
    b = await account();
  const probe = express();
  probe.get(
    '/:id',
    requireSession(a.auth, async (identity, res) => {
      const row = await ownedWorkflow(client, identity, res.req.params.id);
      if (!row) {
        res.sendStatus(404);
        return;
      }
      res.json(row);
    }),
  );
  for (const [user, other] of [
    [a, b],
    [b, a],
  ]) {
    const row = await client.workflow.create({
      data: { name: 'Private', ownerId: user.id },
    });
    const path = '/' + row.id + '?ownerId=' + user.id;
    await request(probe)
      .get(path)
      .set('Cookie', user.key)
      .expect(200, { id: row.id, name: 'Private' });
    await request(probe).get(path).set('Cookie', other.key).expect(404);
    await request(probe).get(path).expect(401);
  }
});
test('auth preflight is credentialed, foreign and missing origins are refused', async () => {
  const { app } = setup();
  const path = '/api/auth/sign-in/email';
  await request(app)
    .options(path)
    .set('Origin', origin)
    .set('Access-Control-Request-Method', 'POST')
    .expect(204)
    .expect('Access-Control-Allow-Credentials', 'true')
    .expect('Access-Control-Allow-Origin', origin)
    .expect('Access-Control-Allow-Methods', /POST/);
  await request(app).post(path).send({}).expect(403);
  await request(app)
    .post(path)
    .set('Origin', 'https://other.invalid')
    .send({})
    .expect(403);
});
test('sensitive requests have a distinct IP budget', async () => {
  const { post } = setup();
  for (let i = 0; i < 12; i++) await post('sign-in/email').expect(400);
  await post('sign-in/email').expect(429);
});
test('production session cookie requires HTTPS', async () => {
  const { register, login } = setup(true),
    address = email();
  await register(address).expect(200);
  const result = await login(address).expect(200);
  assert.match(result.headers['set-cookie'][0], /; Secure/i);
});
test('disabled Google and unused token endpoints cannot be invoked', async () => {
  const { app, post } = setup();
  await request(app)
    .get('/api/v1/auth-options')
    .expect(200, { data: { google: false } });
  await post('sign-in/social', { provider: 'google' }).expect(400);
  await post('get-access-token').expect(400);
});
test('database constraints reject duplicate provider identities and session tokens', async () => {
  const { id } = await account();
  const row = await client.account.findFirstOrThrow({ where: { userId: id } });
  await assert.rejects(
    client.account.create({ data: { ...row, id: randomUUID() } }),
    { code: 'P2002' },
  );
  const session = await client.session.findFirstOrThrow({
    where: { userId: id },
  });
  await assert.rejects(
    client.session.create({ data: { ...session, id: randomUUID() } }),
    { code: 'P2002' },
  );
});

test('a valid signed cookie grants no access when PostgreSQL rejects the connection', async (t) => {
  const { key } = await account();
  const url = new URL(fixture.url);
  url.password = randomUUID();
  const broken = createDatabase(url.href);
  t.after(() => broken.disconnect());
  const config = parseConfig({ NODE_ENV: 'test', BETTER_AUTH_SECRET: secret });
  const app = createApp(
    config,
    logger,
    broken.check,
    createAuth(config, broken.client),
  );
  const result = await request(app)
    .get('/api/v1/me')
    .set('Cookie', key)
    .expect(503);
  assert.deepEqual(result.body.error, {
    code: 'AUTH_UNAVAILABLE',
    message: 'Authentication unavailable',
  });
  assert.ok(!logs.join('').includes(url.password));
  await request(app).get('/health').expect(200);
});

test('untrusted callback and identity fields cannot control email sign-in', async () => {
  const { post, address, id } = await account();
  const login = await post('sign-in/email', {
    email: address,
    password,
    callbackURL: 'https://untrusted.invalid',
    role: 'admin',
    userId: 'other',
  }).expect(200);
  assert.equal(login.headers.location, undefined);
  assert.equal(login.body.redirect, false);
  assert.equal(login.body.user.id, id);
});
