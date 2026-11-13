import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import type { Params } from 'nestjs-pino';

import type { Env } from '../config/env.js';

/**
 * Paths that must never reach logs (SECURITY.md §8). Request bodies are not logged at all;
 * this list is defence in depth for anything that logs objects explicitly.
 */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.currentPassword',
  '*.refreshToken',
  '*.accessToken',
  '*.idToken',
  '*.ciphertext',
  '*.wrappedDek',
  '*.wrappedCsk',
  '*.umkWrappedByPass',
  '*.umkWrappedByRecovery',
  '*.privateKeyWrapped',
  '*.profileCipher',
  '*.umkVerifier',
  '*.kdf',
];

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

export function loggerParams(env: Env): Params {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      redact: { paths: REDACT_PATHS, censor: '[redacted]' },
      // Accept a well-formed upstream request id (e.g. from Cloudflare), otherwise mint one.
      genReqId: (req: IncomingMessage, res: ServerResponse) => {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      serializers: {
        // Log method, path (no query string — may contain tokens), and request id only.
        req: (req: { id: string; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          path: req.url.split('?')[0],
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      autoLogging: { ignore: (req) => (req.url ?? '').startsWith('/v1/health/live') },
      transport:
        env.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { singleLine: true, colorize: true } }
          : undefined,
    },
  };
}
