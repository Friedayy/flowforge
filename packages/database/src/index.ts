import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client.ts';
export {
  databaseUrl,
  readEnvironment,
  validDatabaseUrl,
} from './environment.ts';

// Construct once in each process. The adapter owns and closes its pool.
export function createDatabase(connectionString: string) {
  const adapter = new PrismaPg({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 1000,
    statement_timeout: 1500,
    query_timeout: 1750,
  });
  const client = new PrismaClient({ adapter, log: [], errorFormat: 'minimal' });
  let closing: Promise<void> | undefined;
  return {
    client,
    async check() {
      if (closing) throw new Error('Database closed');
      await client.$queryRaw`SELECT 1`;
    },
    disconnect() {
      return (closing ??= client.$disconnect());
    },
  };
}
