/**
 * Diary passphrase policy. The passphrase protects the User Master Key against an attacker who has a
 * copy of the database (offline Argon2id guessing), so it must be strong — but we guide, not nag.
 */
export const PASSPHRASE_MIN_LENGTH = 10;

export interface PassphraseAssessment {
  ok: boolean;
  /** 0 (very weak) … 4 (very strong) */
  score: 0 | 1 | 2 | 3 | 4;
  /** Rough guessing-entropy estimate in bits (conservative for dictionary words). */
  bits: number;
  problem?: 'too-short' | 'too-common' | 'too-predictable' | 'contains-email' | 'same-as-password';
  hint: string;
}

const COMMON = new Set([
  'password',
  'passphrase',
  'iloveyou',
  'loveyou',
  'qwerty',
  'letmein',
  'welcome',
  'sunshine',
  'princess',
  'football',
  'baseball',
  'dragon',
  'monkey',
  'abc123',
  'admin',
  'limy',
  'diary',
  'mydiary',
  'secret',
  'anhyeuem',
  'emyeuanh',
  'yeuem',
  'yeuanh',
  'matkhau',
  'honey',
  'babe',
  'baby',
  'forever',
  'together',
]);

/** Estimate how guessable a passphrase is. Words count as ~11 bits each (2k-word dictionary), not per char. */
export function assessPassphrase(
  passphrase: string,
  context: { email?: string; loginPassword?: string } = {},
): PassphraseAssessment {
  const p = passphrase.normalize('NFKC');
  const lower = p.toLowerCase();
  const fail = (
    problem: PassphraseAssessment['problem'],
    hint: string,
    bits = 0,
  ): PassphraseAssessment => ({
    ok: false,
    score: bits >= 33 ? 1 : 0,
    bits,
    problem,
    hint,
  });

  if (p.length < PASSPHRASE_MIN_LENGTH) {
    return fail(
      'too-short',
      `Use at least ${PASSPHRASE_MIN_LENGTH} characters — a short sentence works well.`,
    );
  }
  if (context.loginPassword && p === context.loginPassword) {
    return fail('same-as-password', 'Choose something different from your login password.');
  }
  const local = context.email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local)) {
    return fail('contains-email', 'Leave your email address out of it.');
  }
  const squashed = lower.replace(/[\s\d\W_]+/g, '');
  if (
    COMMON.has(squashed) ||
    [...COMMON].some(
      (w) => squashed === w.repeat(Math.max(1, Math.round(squashed.length / w.length))),
    )
  ) {
    return fail('too-common', 'That one is too common. Try a few unrelated words.');
  }
  if (/^(.)\1+$/.test(p) || /^(?:0123456789|1234567890|abcdefghij|qwertyuiop)/i.test(p)) {
    return fail('too-predictable', 'Avoid repeated or sequential characters.');
  }

  const bits = estimateBits(p);
  // ~33 bits ≈ three random words: the floor, given Argon2id makes each offline guess expensive.
  const score = (
    bits < 33 ? 1 : bits < 44 ? 2 : bits < 55 ? 3 : 4
  ) as PassphraseAssessment['score'];
  if (bits < 33)
    return { ok: false, score, bits, problem: 'too-predictable', hint: 'Add another word or two.' };
  return {
    ok: true,
    score,
    bits,
    hint:
      score >= 3
        ? 'Strong. Make sure you’ll remember it.'
        : 'Okay — one more word would make it stronger.',
  };
}

function estimateBits(p: string): number {
  const words = p.split(/[\s\-_.,]+/).filter(Boolean);
  if (words.length >= 3) {
    // Passphrase-style: ~11 bits per word, plus a little for digits/symbols/capitals.
    const extras = (/\d/.test(p) ? 3 : 0) + (/[^\w\s]/.test(p) ? 3 : 0) + (/[A-Z]/.test(p) ? 2 : 0);
    return words.length * 11 + extras;
  }
  // Password-style: character-class entropy, discounted for repeats.
  let pool = 0;
  if (/[a-z]/.test(p)) pool += 26;
  if (/[A-Z]/.test(p)) pool += 26;
  if (/\d/.test(p)) pool += 10;
  if (/[^A-Za-z0-9]/.test(p)) pool += 33;
  if (/[^\x00-\x7F]/.test(p)) pool += 40;
  const unique = new Set(p).size;
  const effectiveLength = Math.min(p.length, unique * 2);
  return Math.round(effectiveLength * Math.log2(Math.max(pool, 2)) * 0.6);
}
