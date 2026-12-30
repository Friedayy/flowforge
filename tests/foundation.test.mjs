import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

for (const app of ['api', 'worker', 'web']) {
  test(app + ' inherits strict compiler options', () => {
    const file = 'apps/' + app + '/tsconfig.json';
    const config = ts.getParsedCommandLineOfConfigFile(
      file,
      {},
      {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic: (error) =>
          assert.fail(String(error.messageText)),
      },
    );
    assert.equal(config.options.strict, true);
    assert.equal(config.options.noUncheckedIndexedAccess, true);
  });
}
for (const service of ['api', 'worker']) {
  test(
    service + ' placeholder exits successfully without infrastructure',
    () => {
      const output = execFileSync(
        process.execPath,
        ['apps/' + service + '/src/index.ts'],
        { encoding: 'utf8', timeout: 5000 },
      );
      assert.deepEqual(JSON.parse(output), {
        service,
        phase: 0,
        status: 'placeholder',
      });
    },
  );
}
test('example environment has no database password', () => {
  assert.match(readFileSync('.env.example', 'utf8'), /^POSTGRES_PASSWORD=$/m);
});
