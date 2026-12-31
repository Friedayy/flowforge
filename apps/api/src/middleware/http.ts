import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Logger } from 'pino';

export function logRequests(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const requestId = randomUUID();
    const started = performance.now();
    res.setHeader('X-Request-ID', requestId);
    res.once('close', () => {
      const status = res.writableFinished ? res.statusCode : 499;
      const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
      logger[level](
        {
          requestId,
          method: req.method,
          route: req.route?.path ?? 'unmatched',
          status,
          durationMs: Math.round(performance.now() - started),
        },
        'HTTP request',
      );
    });
    next();
  };
}

export function fail(
  res: Response,
  status: number,
  code: string,
  message: string,
) {
  res.status(status).json({
    error: { code, message },
    requestId: res.getHeader('X-Request-ID'),
  });
}

export function handleError(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  if (res.headersSent) return next(new Error('Response interrupted'));
  const type =
    error instanceof Error && 'type' in error ? error.type : undefined;
  switch (type) {
    case 'entity.parse.failed':
      return fail(res, 400, 'INVALID_JSON', 'Malformed JSON body');
    case 'entity.too.large':
      return fail(res, 413, 'BODY_TOO_LARGE', 'JSON body exceeds 64 KiB');
    case 'charset.unsupported':
    case 'encoding.unsupported':
      return fail(
        res,
        415,
        'UNSUPPORTED_ENCODING',
        'Unsupported body encoding',
      );
    case 'request.size.invalid':
    case 'request.aborted':
      return fail(res, 400, 'INVALID_REQUEST', 'Invalid request body');
    default:
      return fail(res, 500, 'INTERNAL_ERROR', 'Internal server error');
  }
}
