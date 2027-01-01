import assert from 'node:assert/strict';
import test from 'node:test';
import { databaseUrl } from '../dist/index.js';
import { localSeedUrl } from '../dist/seed.js';

const settings = {
  POSTGRES_DB: 'flowforge',
  POSTGRES_USER: 'a:b@c',
  POSTGRES_PASSWORD: 'a/?%:#@ +&',
};

test('local URL construction percent-encodes credentials exactly once', () => {
  const url = new URL(databaseUrl(settings));
  assert.ok(decodeURIComponent(url.username) === settings.POSTGRES_USER);
  assert.ok(decodeURIComponent(url.password) === settings.POSTGRES_PASSWORD);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.port, '5432');
});
test('explicit URL takes precedence and incomplete credentials fail closed', () => {
  const override = databaseUrl({ ...settings, POSTGRES_PORT: '6543' });
  assert.ok(databaseUrl({ ...settings, DATABASE_URL: override }) === override);
  assert.equal(databaseUrl({}), undefined);
  assert.throws(() => databaseUrl({ POSTGRES_USER: 'user' }));
  assert.throws(() => databaseUrl({ ...settings, POSTGRES_PORT: '0' }));
});
test('seed refuses production, explicit URL overrides and other databases', () => {
  assert.ok(localSeedUrl(settings));
  for (const overrides of [
    { NODE_ENV: 'production' },
    { NODE_ENV: 'test' },
    { POSTGRES_DB: 'other' },
    { DATABASE_URL: databaseUrl(settings) },
  ]) {
    assert.throws(() => localSeedUrl({ ...settings, ...overrides }));
  }
});
