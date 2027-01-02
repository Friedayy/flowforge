import { googleRedirect } from '../src/auth/http.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { parseConfig } from '../src/config/env.ts';
import { createApp } from '../src/app.ts';

test('without authentication configuration private access fails closed', async () => {
  const app = createApp(parseConfig({ LOG_LEVEL: 'silent' }));
  await request(app).get('/api/v1/me').expect(503);
  await request(app).get('/api/auth/get-session').expect(503);
  await request(app).get('/health').expect(200);
});
test('invalid secrets and insecure production auth origins are rejected safely', () => {
  assert.throws(
    () => parseConfig({ BETTER_AUTH_SECRET: 'short' }),
    (error) =>
      !error.message.includes('short') &&
      error.message.includes('BETTER_AUTH_SECRET'),
  );
  assert.throws(
    () =>
      parseConfig({
        NODE_ENV: 'production',
        BETTER_AUTH_URL: 'http://127.0.0.1:4000',
      }),
    /HTTPS/,
  );
  assert.equal(
    parseConfig({ GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' })
      .GOOGLE_CLIENT_ID,
    undefined,
  );
});

test('Google callback returns only to the dashboard or fixed local error page', () => {
  const web = 'http://127.0.0.1:3000';
  assert.equal(googleRedirect(web, web + '/dashboard'), web + '/dashboard');
  for (const input of [
    null,
    'https://other.invalid',
    '//other.invalid',
    web + '/login?oauth=error&error=access_denied',
    web + '/dashboard?jump=external',
  ]) {
    assert.equal(googleRedirect(web, input), web + '/login?oauth=error');
  }
});
