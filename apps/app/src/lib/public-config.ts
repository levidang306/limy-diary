import { publicConfigSchema, type PublicConfig } from '@limy/contracts';
import { useEffect, useSyncExternalStore } from 'react';

import { api } from './api';

/** What the app assumes until the server answers (and if it can't). */
const DEFAULTS: PublicConfig = {
  signupsOpen: true,
  maintenanceMessage: null,
  features: { memoryFilms: true },
};
const STALE_MS = 5 * 60_000;

let current = DEFAULTS;
let fetchedAt = 0;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function refresh(): Promise<void> {
  inflight ??= api
    .request('GET', '/v1/config', { schema: publicConfigSchema, auth: false })
    .then(
      (cfg) => {
        current = cfg;
        fetchedAt = Date.now();
        listeners.forEach((l) => l());
      },
      () => {
        fetchedAt = Date.now() - STALE_MS + 30_000; // offline: try again in 30 s
      },
    )
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/**
 * Server-managed switches (admin dashboard → Config): sign-ups open, a maintenance notice, feature
 * flags. Public and content-free; refreshed at most every 5 minutes while screens use it.
 */
export function usePublicConfig(): PublicConfig {
  const cfg = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
  );
  useEffect(() => {
    if (Date.now() - fetchedAt > STALE_MS) void refresh();
  }, []);
  return cfg;
}
