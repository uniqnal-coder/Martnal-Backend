import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { metrics } from './metrics';

const INCOMING_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** Writes one line per finished request: JSON in production, short text in development. */
export type AccessLogger = (line: Record<string, unknown>) => void;

export const jsonAccessLogger: AccessLogger = (line) =>
  process.stdout.write(`${JSON.stringify(line)}\n`);

export const textAccessLogger: AccessLogger = (line) =>
  process.stdout.write(
    `${line.method} ${line.path} ${line.status} ${line.ms}ms ${line.requestId}\n`,
  );

/**
 * Gives every request an id (kept from `x-request-id` when the proxy sent a sane one), returns it
 * in the `x-request-id` header and in error bodies, and on finish records metrics and an access log
 * line with the route pattern (never query strings or bodies, which can hold personal data).
 */
export function requestContext(log: AccessLogger | null) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const incoming = req.header('x-request-id');
    const id = incoming && INCOMING_ID.test(incoming) ? incoming : randomUUID();
    (req as Request & { id: string }).id = id;
    res.setHeader('x-request-id', id);
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const seconds = Number(process.hrtime.bigint() - started) / 1e9;
      // The matched route ("/api/v1/posts/:id"), so metrics do not explode per id.
      const route = req.route?.path ? `${req.baseUrl}${String(req.route.path)}` : 'unmatched';
      metrics.observe(req.method, route, res.statusCode, seconds);
      log?.({
        time: new Date().toISOString(),
        level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
        msg: 'request',
        requestId: id,
        method: req.method,
        path: route,
        status: res.statusCode,
        ms: Math.round(seconds * 1000),
        userId: (req as Request & { user?: { id: string } }).user?.id ?? null,
      });
    });
    next();
  };
}
