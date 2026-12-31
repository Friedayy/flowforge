import { createServer } from 'node:http';
import { pino } from 'pino';
import { createApp } from './app.ts';
import type { Config } from './config/env.ts';
import { service } from './routes/status.ts';

export function startServer(config: Config) {
  const logger = pino({ level: config.LOG_LEVEL, base: { service } });
  const server = createServer(createApp(config, logger));
  let closing = false;

  function shutdown(signal: NodeJS.Signals) {
    if (closing) return;
    closing = true;
    logger.info({ signal }, 'Draining HTTP connections');
    const deadline = setTimeout(() => {
      logger.error('HTTP shutdown timed out');
      process.exitCode = 1;
      server.closeAllConnections();
    }, 10_000);
    deadline.unref();
    server.close(() => {
      clearTimeout(deadline);
      logger.info('HTTP server closed');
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
