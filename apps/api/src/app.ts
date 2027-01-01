import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pino, type Logger } from 'pino';
import type { Config } from './config/env.ts';
import { fail, handleError, logRequests } from './middleware/http.ts';
import { ready } from './routes/ready.ts';
import { statusRoutes } from './routes/status.ts';

export function createApp(
  config: Config,
  logger: Logger = pino({ level: config.LOG_LEVEL }),
  checkDatabase?: () => Promise<void>,
) {
  const app = express();
  app.set('env', config.NODE_ENV);
  app.use(logRequests(logger));
  app.use(helmet());
  app.use((req, res, next) => {
    res.vary('Origin');
    const origin = req.get('Origin');
    if (origin !== undefined && origin !== config.WEB_ORIGIN) {
      return fail(res, 403, 'ORIGIN_DENIED', 'Origin is not allowed');
    }
    next();
  });
  app.use(
    cors({
      origin: [config.WEB_ORIGIN],
      methods: ['GET', 'HEAD'],
      allowedHeaders: ['Content-Type'],
      exposedHeaders: ['X-Request-ID'],
    }),
  );
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, res) =>
        fail(res, 429, 'RATE_LIMITED', 'Too many requests'),
    }),
  );
  app.use(express.json({ limit: '64kb', inflate: false }));
  app.get('/ready', ready(checkDatabase));
  app.use(statusRoutes);
  app.use((_req, res) => fail(res, 404, 'NOT_FOUND', 'Route not found'));
  app.use(handleError);
  return app;
}
