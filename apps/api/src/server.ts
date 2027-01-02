import { createAuth } from './auth/service.ts';
import { createDatabase } from '@flowforge/database';
import { createServer } from 'node:http';
import { pino } from 'pino';
import { createApp } from './app.ts';
import type { Config } from './config/env.ts';
import { service } from './routes/status.ts';

export function startServer(config: Config) {
  const logger = pino({ level: config.LOG_LEVEL, base: { service } });
  const database = config.DATABASE_URL
    ? createDatabase(config.DATABASE_URL)
    : undefined;
  const auth =
    database &&
    config.BETTER_AUTH_SECRET &&
    (config.NODE_ENV !== 'production' || config.BETTER_AUTH_URL)
      ? createAuth(config, database.client)
      : undefined;
  const server = createServer(createApp(config, logger, database?.check, auth));
  let closing = false;

  function shutdown(signal: NodeJS.Signals) {
    if (closing) return;
    closing = true;
    logger.info({ signal }, 'Draining HTTP connections');
    const deadline = setTimeout(() => {
      logger.error('Shutdown timed out');
      server.closeAllConnections();
      process.exit(1);
    }, 10_000);
    deadline.unref();
    server.close(async () => {
      try {
        await database?.disconnect();
        logger.info('HTTP server and database closed');
      } catch {
        logger.error('Database shutdown failed');
        process.exitCode = 1;
      } finally {
        clearTimeout(deadline);
      }
    });
  }

  server.on('error', (error: NodeJS.ErrnoException) => {
    const message =
      error.code === 'EADDRINUSE'
        ? 'API port is already in use'
        : 'HTTP server failed';
    // Startup failures must remain visible even when request logging is silent.
    pino().fatal({ port: config.API_PORT, code: error.code }, message);
    process.exitCode = 1;
    if (server.listening) shutdown('SIGTERM');
  });
  server.listen(config.API_PORT, '127.0.0.1', () => {
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    logger.info({ port: config.API_PORT }, 'HTTP server listening');
  });
}
