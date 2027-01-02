import { randomBytes } from 'node:crypto';
import { appendFileSync, chmodSync, readFileSync } from 'node:fs';
const file = new URL('../.env', import.meta.url);
const contents = readFileSync(file, 'utf8');
chmodSync(file, 0o600);
if (!/^\s*(?:export\s+)?BETTER_AUTH_SECRET\s*=/m.test(contents)) {
  appendFileSync(
    file,
    '\nBETTER_AUTH_SECRET=' + randomBytes(48).toString('base64url') + '\n',
  );
  console.log('Added local authentication secret.');
} else console.log('Existing authentication setting left unchanged.');
