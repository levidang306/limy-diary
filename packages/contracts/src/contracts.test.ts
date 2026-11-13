import { describe, expect, it } from 'vitest';

import { base64url, errorResponseSchema, isoDate, readyResponseSchema } from './index.js';

describe('contracts', () => {
  it('base64url accepts unpadded url-safe strings only', () => {
    expect(base64url.safeParse('AQID_-x').success).toBe(true);
    expect(base64url.safeParse('AQID+/x=').success).toBe(false);
  });

  it('isoDate accepts calendar dates only', () => {
    expect(isoDate.safeParse('2026-11-13').success).toBe(true);
    expect(isoDate.safeParse('2026-13-01').success).toBe(false);
    expect(isoDate.safeParse('2026-11-13T10:00:00Z').success).toBe(false);
  });

  it('parses health and error envelopes', () => {
    expect(
      readyResponseSchema.parse({
        status: 'ok',
        checks: { database: { status: 'ok', latencyMs: 3 } },
      }).status,
    ).toBe('ok');
    expect(
      errorResponseSchema.safeParse({ error: { code: 'NOT_FOUND', message: 'x' } }).success,
    ).toBe(true);
    expect(errorResponseSchema.safeParse({ message: 'x' }).success).toBe(false);
  });
});
