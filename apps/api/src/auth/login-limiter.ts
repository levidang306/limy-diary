import { Injectable } from '@nestjs/common';

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 50_000;

/**
 * Per-account login failure limiter (SECURITY.md §2: 5 failures / 15 min), complementing per-IP
 * throttling. In-memory: correct for the single-instance MVP; move to Postgres before scaling out.
 */
@Injectable()
export class LoginLimiter {
  private readonly failures = new Map<string, { count: number; resetAt: number }>();

  isLocked(key: string, now = Date.now()): boolean {
    const entry = this.failures.get(key);
    if (!entry) return false;
    if (entry.resetAt <= now) {
      this.failures.delete(key);
      return false;
    }
    return entry.count >= MAX_FAILURES;
  }

  recordFailure(key: string, now = Date.now()): void {
    const entry = this.failures.get(key);
    if (!entry || entry.resetAt <= now) {
      if (this.failures.size >= MAX_ENTRIES) this.prune(now);
      this.failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      entry.count += 1;
    }
  }

  reset(key: string): void {
    this.failures.delete(key);
  }

  private prune(now: number): void {
    for (const [k, v] of this.failures) if (v.resetAt <= now) this.failures.delete(k);
    // Still full (attack): drop the oldest half rather than grow without bound.
    if (this.failures.size >= MAX_ENTRIES) {
      let i = 0;
      for (const k of this.failures.keys()) if (i++ < MAX_ENTRIES / 2) this.failures.delete(k);
    }
  }
}
