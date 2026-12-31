import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

function attemptStartup(port) {
  const child = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('../src/index.ts', import.meta.url))],
    {
      env: {
        API_PORT: port,
        LOG_LEVEL: 'silent',
        NODE_ENV: 'test',
        WEB_ORIGIN: 'http://localhost:3000',
      },
      encoding: 'utf8',
      timeout: 5000,
      killSignal: 'SIGKILL',
    },
  );
  assert.equal(child.status, 1);
  return JSON.parse(child.stdout);
}

test('invalid settings stop the process without leaking values', () => {
  const log = attemptStartup('sensitive-input');
  assert.match(log.msg, /API_PORT/);
  assert.doesNotMatch(log.msg, /sensitive-input/);
});

test('occupied loopback port fails cleanly even with silent HTTP logs', async (t) => {
  const listener = createServer().listen(0, '127.0.0.1');
  t.after(() => listener.close());
  await once(listener, 'listening');
  const log = attemptStartup(String(listener.address().port));
  assert.equal(log.code, 'EADDRINUSE');
});
