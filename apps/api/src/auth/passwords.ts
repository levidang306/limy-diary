import { createHash } from 'node:crypto';

import { hash, verify } from '@node-rs/argon2';

/** OWASP-recommended Argon2id parameters (19 MiB, 2 iterations, 1 lane). Algorithm 2 = Argon2id. */
const OPTIONS = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password.normalize('NFKC'), OPTIONS);
}

/** Hash of a random string, verified against when the account doesn't exist so timing is uniform. */
let dummyHash: Promise<string> | null = null;

export async function verifyPassword(
  passwordHash: string | null,
  password: string,
): Promise<boolean> {
  dummyHash ??= hashPassword('limy-timing-equaliser-' + Math.random());
  const target = passwordHash ?? (await dummyHash);
  try {
    const ok = await verify(target, password.normalize('NFKC'));
    return ok && passwordHash !== null;
  } catch {
    return false;
  }
}

/**
 * Have I Been Pwned k-anonymity check: only the first 5 hex chars of the SHA-1 leave the server.
 * Fails open (returns false) on network errors or timeouts — availability over strictness.
 */
export async function isBreachedPassword(password: string, timeoutMs = 2000): Promise<boolean> {
  const sha1 = createHash('sha1').update(password).digest('hex').toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'limy-api' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return false;
    const body = await res.text();
    return body.split('\n').some((line) => {
      const [hashSuffix, count] = line.trim().split(':');
      return hashSuffix === suffix && Number(count) > 0;
    });
  } catch {
    return false;
  }
}
