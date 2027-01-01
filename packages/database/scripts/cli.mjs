import { spawnSync } from 'node:child_process';
import { databaseUrl, readEnvironment } from '../src/environment.ts';

const commands = {
  migrate: ['migrate', 'deploy'],
  status: ['migrate', 'status'],
  studio: ['studio', '--browser', 'none'],
};
const action = process.argv[2];
try {
  const url = databaseUrl(readEnvironment());
  if (!url || !Object.hasOwn(commands, action)) throw new Error();
  // Prisma diagnostics can contain datasource details. Only publish safe status codes.
  const studio = action === 'studio';
  if (studio)
    console.log(
      'Opening local Prisma Studio on port 5555. Press Ctrl+C to stop.',
    );
  const result = spawnSync('prisma', commands[action], {
    env: { ...process.env, DATABASE_URL: url },
    encoding: 'utf8',
    stdio: studio ? 'ignore' : 'pipe',
  });
  if (result.status !== 0) {
    const code = (result.stderr + result.stdout).match(/\bP\d{4}\b/)?.[0];
    console.error(
      'Prisma command failed',
      code ?? 'Check PostgreSQL availability and pending migrations.',
    );
    process.exitCode = 1;
  } else
    console.log(
      action === 'status'
        ? 'Database migrations are up to date.'
        : 'Prisma command completed.',
    );
} catch {
  console.error('Check DATABASE_URL or local Compose settings.');
  process.exitCode = 1;
}
