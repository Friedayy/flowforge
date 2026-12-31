import { Router } from 'express';

export const service = 'flowforge-api';
export const statusRoutes = Router();

statusRoutes.get('/health', (_req, res) => {
  res.json({
    data: {
      service,
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: process.uptime(),
    },
  });
});

statusRoutes.get('/api/v1/status', (_req, res) => {
  res.json({ data: { service, status: 'ok', version: 'v1' } });
});
