import { ADMIN_CLIENT, CLIENT_HEADER, errorResponseSchema } from '@limy/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { z } from 'zod';

export const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

let onSignedOut: (() => void) | null = null;
/** Called when the session ends (401) so the app can show the sign-in screen. */
export function setSignedOutHandler(fn: (() => void) | null): void {
  onSignedOut = fn;
}

/**
 * Admin API call. The session lives in an HttpOnly cookie (never readable here); every request
 * carries the client header the API requires. Responses are parsed with the shared contracts.
 */
export async function api<S extends z.ZodType | undefined = undefined>(
  path: string,
  opts: { method?: string; body?: unknown; schema?: S } = {},
): Promise<S extends z.ZodType ? z.infer<S> : void> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/v1/admin${path}`, {
      method: opts.method ?? 'GET',
      credentials: 'include',
      headers: {
        [CLIENT_HEADER]: ADMIN_CLIENT,
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Can’t reach the Limy API. Check your connection.');
  }
  if (!res.ok) {
    const parsed = errorResponseSchema.safeParse(await res.json().catch(() => null));
    const err = parsed.success
      ? new ApiError(res.status, parsed.data.error.code, parsed.data.error.message)
      : new ApiError(res.status, 'ERROR', `Request failed (${res.status})`);
    if (res.status === 401 && !path.startsWith('/auth/')) onSignedOut?.();
    throw err;
  }
  if (!opts.schema || res.status === 204) return undefined as never;
  return opts.schema.parse(await res.json()) as never;
}

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/** Load data for a page; reloads when `key` changes. Stale responses are ignored. */
export function useLoad<T>(load: () => Promise<T>, key: string): Loaded<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    loadRef.current().then(
      (data) => live && setState({ data, error: null, loading: false }),
      (e: unknown) =>
        live &&
        setState((s) => ({
          data: s.data,
          error: e instanceof Error ? e.message : 'Something went wrong',
          loading: false,
        })),
    );
    return () => {
      live = false;
    };
  }, [key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
