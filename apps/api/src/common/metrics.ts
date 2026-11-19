import type { NextFunction, Request, Response } from 'express';

/** In-process request counters for the admin System page (since this process started). */
export const requestMetrics = {
  startedAt: new Date(),
  total: 0,
  serverErrors: 0,
};

export function countRequests(_req: Request, res: Response, next: NextFunction): void {
  res.on('finish', () => {
    requestMetrics.total += 1;
    if (res.statusCode >= 500) requestMetrics.serverErrors += 1;
  });
  next();
}
