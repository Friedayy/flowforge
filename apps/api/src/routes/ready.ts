import type { RequestHandler } from 'express';
import { fail } from '../middleware/http.ts';

export function ready(check?: () => Promise<void>): RequestHandler {
  return async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    let timer: NodeJS.Timeout | undefined;
    try {
      if (!check) throw new Error('Database not configured');
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Readiness deadline')), 2000);
      });
      await Promise.race([check(), timeout]);
      res.json({ data: { status: 'ready' } });
    } catch {
      fail(res, 503, 'NOT_READY', 'Service unavailable');
    } finally {
      clearTimeout(timer);
    }
  };
}
