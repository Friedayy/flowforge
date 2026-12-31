import assert from 'node:assert/strict';
import test from 'node:test';
import { parseConfig } from '../src/config/env.ts';

test('defaults apply only to missing settings and exclude unrelated secrets', () => {
  assert.deepEqual(parseConfig({ POSTGRES_PASSWORD: 'private' }), {
    NODE_ENV: 'development',
    API_PORT: 4000,
    WEB_ORIGIN: 'http://127.0.0.1:3000',
    LOG_LEVEL: 'info',
  });
});

test('validated overrides yield a numeric port', () => {
  const input = {
    NODE_ENV: 'production',
    API_PORT: '8080',
    WEB_ORIGIN: 'https://web.example',
    LOG_LEVEL: 'warn',
  };
  assert.deepEqual(parseConfig(input), { ...input, API_PORT: 8080 });
});

for (const [key, values] of Object.entries({
  API_PORT: ['', '0', '-1', '1e3', '3.5', '65536', '4000junk'],
  NODE_ENV: ['prod', ''],
  WEB_ORIGIN: [
    '*',
    'null',
    'file:///tmp',
    'https://private@web.example',
    'https://web.example/path',
    'https://web.example/',
    'https://web.example?token=private',
  ],
  LOG_LEVEL: ['verbose', ''],
})) {
  test('rejects invalid ' + key, () => {
    for (const value of values)
      assert.throws(() => parseConfig({ [key]: value }), new RegExp(key));
  });
}
test('reports multiple invalid keys without echoing values', () => {
  assert.throws(
    () => parseConfig({ API_PORT: 'private', LOG_LEVEL: 'private' }),
    (error) =>
      error.message.includes('API_PORT') &&
      error.message.includes('LOG_LEVEL') &&
      !error.message.includes('private'),
  );
});
