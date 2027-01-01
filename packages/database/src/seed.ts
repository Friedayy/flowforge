import { createDatabase, databaseUrl, readEnvironment } from './index.ts';
import { pathToFileURL } from 'node:url';

export function localSeedUrl(env: NodeJS.ProcessEnv) {
  if (
    (env.NODE_ENV ?? 'development') !== 'development' ||
    env.DATABASE_URL !== undefined ||
    env.POSTGRES_DB !== 'flowforge'
  )
    throw new Error('Development Compose database required');
  const url = databaseUrl(env);
  if (!url) throw new Error('Missing local database settings');
  return url;
}

export async function seed(
  client: ReturnType<typeof createDatabase>['client'],
) {
  // An existing identity, including a collision with a real record, is never modified.
  const email = 'phase2-fixture@example.invalid';
  const id = 'flowforge-dev-fixture';
  return client.$transaction(async (tx) => {
    const existing = await tx.user.findFirst({
      where: { OR: [{ id }, { email }] },
      select: { id: true },
    });
    if (existing) return false;
    await tx.user.create({
      data: {
        id,
        name: 'Demo Owner',
        email,
        workflows: {
          create: {
            name: 'Development draft',
            versions: {
              create: { number: 1, definition: { nodes: [], edges: [] } },
            },
          },
        },
      },
    });
    return true;
  });
}

async function run() {
  const database = createDatabase(localSeedUrl(readEnvironment()));
  try {
    console.log(
      (await seed(database.client))
        ? 'Created fictional draft.'
        : 'Existing identity left untouched.',
    );
  } finally {
    await database.disconnect();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  run().catch(() => {
    console.error(
      'Seed refused or failed. Check development mode, local Compose settings and migration status.',
    );
    process.exitCode = 1;
  });
}
