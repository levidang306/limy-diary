import {
  CLIENT_HEADER,
  authResponseSchema,
  errorResponseSchema,
  type AuthResponse,
} from '@limy/contracts';
import { Platform } from 'react-native';
import type { z } from 'zod';

import { getLocale, translate, translateError } from '@/i18n/runtime';

import { API_URL } from './config';
import { tokenStore } from './token-store';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: { path: string; message: string }[],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /**
   * Message for a specific form field from a 422 response, if any. The server writes these in
   * English; other languages get a generic "check this" message.
   */
  fieldError(path: string): string | undefined {
    const m = this.details?.find((d) => d.path === path)?.message;
    return m && getLocale() !== 'en' ? translate('errors.VALIDATION_FAILED') : m;
  }
}

const NETWORK_ERROR = () => new ApiError(0, 'NETWORK', translate('errors.NETWORK'));

type Listener = (session: AuthResponse | null) => void;

/**
 * Small typed HTTP client.
 * - Access token lives in memory only.
 * - On a 401 it refreshes once (single-flight, shared by concurrent requests) and retries.
 * - Native sends the refresh token from secure storage; web relies on the HttpOnly cookie.
 */
class ApiClient {
  private accessToken: string | null = null;
  private refreshing: Promise<AuthResponse | null> | null = null;
  private listeners = new Set<Listener>();

  onSessionChange(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Store tokens from a login/signup/refresh response and notify listeners. */
  async adopt(session: AuthResponse): Promise<AuthResponse> {
    this.accessToken = session.accessToken;
    if (session.refreshToken && tokenStore.holdsRefreshToken)
      await tokenStore.set(session.refreshToken);
    this.listeners.forEach((l) => l(session));
    return session;
  }

  async clear(): Promise<void> {
    this.accessToken = null;
    await tokenStore.clear();
    this.listeners.forEach((l) => l(null));
  }

  /** Exchange the stored refresh token for a new session. Resolves null when signed out. */
  refresh(): Promise<AuthResponse | null> {
    this.refreshing ??= (async () => {
      try {
        const refreshToken = await tokenStore.get();
        if (tokenStore.holdsRefreshToken && !refreshToken) return null;
        const res = await this.raw(
          'POST',
          '/v1/auth/refresh',
          refreshToken ? { refreshToken } : {},
          false,
        );
        if (res.status === 401 || res.status === 403) {
          await this.clear();
          return null;
        }
        if (!res.ok) throw await this.toError(res);
        return await this.adopt(authResponseSchema.parse(await res.json()));
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  async request<S extends z.ZodType | undefined = undefined>(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    path: string,
    opts: { body?: unknown; schema?: S; auth?: boolean } = {},
  ): Promise<S extends z.ZodType ? z.output<S> : void> {
    const auth = opts.auth ?? true;
    let res = await this.raw(method, path, opts.body, auth);
    if (res.status === 401 && auth) {
      const refreshed = await this.refresh();
      if (!refreshed) throw await this.toError(res);
      res = await this.raw(method, path, opts.body, auth);
    }
    if (!res.ok) throw await this.toError(res);
    if (res.status === 204 || !opts.schema) return undefined as never;
    return opts.schema.parse(await res.json()) as never;
  }

  private async raw(method: string, path: string, body: unknown, auth: boolean): Promise<Response> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      [CLIENT_HEADER]: Platform.OS,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth && this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;
    try {
      return await fetch(`${API_URL}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        // Web: send/receive the HttpOnly refresh cookie (path-scoped to /v1/auth by the API).
        credentials: Platform.OS === 'web' ? 'include' : 'omit',
      });
    } catch {
      throw NETWORK_ERROR();
    }
  }

  private async toError(res: Response): Promise<ApiError> {
    try {
      const parsed = errorResponseSchema.safeParse(await res.json());
      if (parsed.success) {
        const { code, message, details } = parsed.data.error;
        return new ApiError(
          res.status,
          code,
          translateError(code, message),
          Array.isArray(details) ? (details as never) : undefined,
        );
      }
    } catch {
      // fall through
    }
    return new ApiError(res.status, 'HTTP_' + res.status, translate('common.genericError'));
  }
}

export const api = new ApiClient();
