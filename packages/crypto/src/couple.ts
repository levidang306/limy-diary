/**
 * Couple-space cryptography (docs/ENCRYPTION.md §6.5, §6.7, §6.4).
 *
 * - CSK: random 256-bit Couple Space Key, versioned. Each member stores it wrapped with their own UMK.
 * - Invite: a 16-char code `LLLL-SSSS-SSSS-SSSS`. `LLLL` (lookup id) is the only part the server sees;
 *   the 12-char secret (60 bits) goes through Argon2id to an Invite Wrapping Key that wraps the CSK.
 *   A one-way "proof" derived from it lets the server check the invitee holds the code without
 *   learning anything that opens the CSK.
 * - Re-share: after a member resets their diary, the partner seals the CSK to the member's new X25519
 *   identity key (anonymous sealed box), bound to the space id and key version inside the payload.
 */
import type { LimyCrypto } from './index.js';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const INVITE_CODE_LENGTH = 16;
export const INVITE_LOOKUP_LENGTH = 4;
/** Argon2id cost for invite secrets (60-bit secret × this cost ⇒ offline guessing is infeasible). */
export const INVITE_KDF = { opsLimit: 3, memLimit: 64 * 1024 * 1024 } as const;

export interface ParsedInviteCode {
  /** Canonical display form, e.g. `ABCD-EFGH-JKMN-PQRS`. */
  code: string;
  lookupId: string;
  secret: string;
}

export interface CoupleProfile {
  /** YYYY-MM-DD the couple got together (optional; drives "N days together"). */
  startDate?: string;
  /** Optional shared name, e.g. "Minh & Linh". */
  title?: string;
}

export interface CreatedInvite extends ParsedInviteCode {
  kdfSalt: Uint8Array;
  wrappedCsk: Uint8Array;
  /** Send to the server once at creation; it stores only a hash. */
  proof: Uint8Array;
}

export class InviteCodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InviteCodeError';
  }
}

export function createCoupleCrypto(c: LimyCrypto) {
  const cskCtx = (spaceId: string, userId: string, version: number) => ({
    type: 'csk',
    id: `${spaceId}:${userId}`,
    keyVersion: version,
  });
  const inviteCtx = (lookupId: string, version: number) => ({
    type: 'csk-invite',
    id: lookupId,
    keyVersion: version,
  });
  const profileCtx = (spaceId: string, version: number) => ({
    type: 'couple-profile',
    id: spaceId,
    keyVersion: version,
  });

  function format(chars: string): string {
    return chars.match(/.{1,4}/g)!.join('-');
  }

  /** Uniform random Crockford characters (256 is a multiple of 32, so `& 31` has no bias). */
  function randomChars(n: number): string {
    const bytes = c.randomKey();
    let out = '';
    for (let i = 0; i < n; i++) out += CROCKFORD[bytes[i]! & 31];
    return out;
  }

  function generateInviteCode(): ParsedInviteCode {
    const chars = randomChars(INVITE_CODE_LENGTH);
    return {
      code: format(chars),
      lookupId: chars.slice(0, INVITE_LOOKUP_LENGTH),
      secret: chars.slice(INVITE_LOOKUP_LENGTH),
    };
  }

  /** Accepts the code as typed or pasted (case, spaces, dashes, O/0 and I/L/1 confusion). */
  function parseInviteCode(input: string): ParsedInviteCode {
    const cleaned = input
      .toUpperCase()
      .replace(/[\s-]/g, '')
      .replace(/O/g, '0')
      .replace(/[IL]/g, '1');
    if (cleaned.length !== INVITE_CODE_LENGTH)
      throw new InviteCodeError('An invite code has 16 characters.');
    for (const ch of cleaned)
      if (!CROCKFORD.includes(ch)) throw new InviteCodeError('That code has an invalid character.');
    return {
      code: format(cleaned),
      lookupId: cleaned.slice(0, INVITE_LOOKUP_LENGTH),
      secret: cleaned.slice(INVITE_LOOKUP_LENGTH),
    };
  }

  function inviteKeys(secret: string, salt: Uint8Array): { iwk: Uint8Array; proof: Uint8Array } {
    const iwk = c.deriveKeyFromPassphrase(`limy-invite:${secret}`, { salt, ...INVITE_KDF });
    return { iwk, proof: c.deriveSubkey(iwk, 'invite-proof:v1') };
  }

  /** Inviter: wrap the CSK under a fresh invite code. */
  function createInvite(csk: Uint8Array, cskVersion: number): CreatedInvite {
    const parsed = generateInviteCode();
    const kdfSalt = c.newKdfParams(INVITE_KDF).salt;
    const { iwk, proof } = inviteKeys(parsed.secret, kdfSalt);
    try {
      return {
        ...parsed,
        kdfSalt,
        proof,
        wrappedCsk: c.wrapKey(iwk, csk, inviteCtx(parsed.lookupId, cskVersion)),
      };
    } finally {
      c.wipe(iwk);
    }
  }

  /** Invitee: open the CSK with the code. Throws if the code doesn't match this invite. */
  function openInvite(
    code: ParsedInviteCode,
    invite: { kdfSalt: Uint8Array; wrappedCsk: Uint8Array; cskVersion: number },
  ): { csk: Uint8Array; proof: Uint8Array } {
    const { iwk, proof } = inviteKeys(code.secret, invite.kdfSalt);
    try {
      return {
        csk: c.unwrapKey(iwk, invite.wrappedCsk, inviteCtx(code.lookupId, invite.cskVersion)),
        proof,
      };
    } finally {
      c.wipe(iwk);
    }
  }

  /** Proof only (to decline without opening anything). */
  function inviteProof(code: ParsedInviteCode, kdfSalt: Uint8Array): Uint8Array {
    const { iwk, proof } = inviteKeys(code.secret, kdfSalt);
    c.wipe(iwk);
    return proof;
  }

  function wrapCsk(
    umk: Uint8Array,
    csk: Uint8Array,
    spaceId: string,
    userId: string,
    version: number,
  ) {
    return c.wrapKey(umk, csk, cskCtx(spaceId, userId, version));
  }

  function unwrapCsk(
    umk: Uint8Array,
    wrapped: Uint8Array,
    spaceId: string,
    userId: string,
    version: number,
  ) {
    return c.unwrapKey(umk, wrapped, cskCtx(spaceId, userId, version));
  }

  function sealProfile(
    csk: Uint8Array,
    spaceId: string,
    version: number,
    profile: CoupleProfile,
  ): Uint8Array {
    return c.sealJson(csk, profile, profileCtx(spaceId, version));
  }

  function openProfile(
    csk: Uint8Array,
    spaceId: string,
    version: number,
    blob: Uint8Array,
  ): CoupleProfile {
    return c.openJson<CoupleProfile>(csk, blob, profileCtx(spaceId, version));
  }

  /** Partner-assisted recovery: seal the CSK to a member's (new) identity public key. */
  function sealCskTo(
    publicKey: Uint8Array,
    csk: Uint8Array,
    spaceId: string,
    version: number,
  ): Uint8Array {
    return c.sealToPublicKey(
      c.utf8.encode(JSON.stringify({ s: spaceId, v: version, k: c.toB64(csk) })),
      publicKey,
    );
  }

  function openResharedCsk(
    sealed: Uint8Array,
    publicKey: Uint8Array,
    privateKey: Uint8Array,
    expected: { spaceId: string; version: number },
  ): Uint8Array {
    const msg = JSON.parse(c.utf8.decode(c.openSealed(sealed, publicKey, privateKey))) as {
      s: string;
      v: number;
      k: string;
    };
    if (msg.s !== expected.spaceId || msg.v !== expected.version)
      throw new InviteCodeError('Key is for a different space');
    return c.fromB64(msg.k);
  }

  /** Short human-comparable fingerprint of an identity key ("1234 5678 9012"). */
  function safetyCode(publicKey: Uint8Array): string {
    const h = c.deriveSubkey(
      new Uint8Array([...publicKey, ...new Uint8Array(Math.max(0, 16 - publicKey.length))]),
      'safety-code:v1',
    );
    let digits = '';
    for (let i = 0; digits.length < 12; i++) digits += String(h[i]! % 10);
    return digits.match(/.{4}/g)!.join(' ');
  }

  return {
    generateInviteCode,
    parseInviteCode,
    createInvite,
    openInvite,
    inviteProof,
    wrapCsk,
    unwrapCsk,
    sealProfile,
    openProfile,
    sealCskTo,
    openResharedCsk,
    safetyCode,
  };
}

export type CoupleCrypto = ReturnType<typeof createCoupleCrypto>;
