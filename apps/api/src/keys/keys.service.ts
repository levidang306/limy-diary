import type {
  ChangePassphraseRequest,
  ChangeRecoveryRequest,
  KeysResponse,
  PutKeysRequest,
} from '@limy/contracts';
import { Injectable } from '@nestjs/common';

import { Errors } from '../common/errors.js';
import { safeEqual, sha256 } from '../common/secure-random.js';
import type { UserKeys } from '../generated/prisma/client.js';
import { MediaService } from '../media/media.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** How recently the user must have signed in on this device to reset their diary keys. */
export const RECENT_AUTH_MS = 10 * 60 * 1000;

const bytes = (b64: string) => Buffer.from(b64, 'base64url');
const b64 = (buf: Uint8Array) => Buffer.from(buf).toString('base64url');

/**
 * Stores and serves wrapped key blobs. Nothing here can decrypt anything: the UMK only ever exists on
 * the user's devices (docs/ENCRYPTION.md §5). The verifier hash lets us demand proof of UMK knowledge
 * for changes without learning the UMK.
 */
@Injectable()
export class KeysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  async get(userId: string): Promise<KeysResponse> {
    const keys = await this.prisma.userKeys.findUnique({ where: { userId } });
    if (!keys) throw Errors.keysNotSet();
    return toResponse(keys);
  }

  async create(userId: string, body: PutKeysRequest): Promise<KeysResponse> {
    try {
      const keys = await this.prisma.userKeys.create({
        data: {
          userId,
          suite: body.suite,
          umkVersion: body.umkVersion,
          kdfSalt: bytes(body.kdf.salt),
          kdfOpsLimit: body.kdf.opsLimit,
          kdfMemLimit: body.kdf.memLimit,
          umkWrappedByPass: bytes(body.umkWrappedByPass),
          umkWrappedByRecovery: bytes(body.umkWrappedByRecovery),
          publicKey: bytes(body.publicKey),
          privateKeyWrapped: bytes(body.privateKeyWrapped),
          umkVerifierHash: sha256(body.umkVerifier),
        },
      });
      return toResponse(keys);
    } catch (err) {
      // Unique violation on userId: keys already exist. Never silently overwrite a UMK.
      if ((err as { code?: string }).code === 'P2002') throw Errors.keysExist();
      throw err;
    }
  }

  async changePassphrase(userId: string, body: ChangePassphraseRequest): Promise<KeysResponse> {
    await this.assertProof(userId, body.umkVerifier);
    const keys = await this.prisma.userKeys.update({
      where: { userId },
      data: {
        kdfSalt: bytes(body.kdf.salt),
        kdfOpsLimit: body.kdf.opsLimit,
        kdfMemLimit: body.kdf.memLimit,
        umkWrappedByPass: bytes(body.umkWrappedByPass),
      },
    });
    return toResponse(keys);
  }

  async changeRecovery(userId: string, body: ChangeRecoveryRequest): Promise<KeysResponse> {
    await this.assertProof(userId, body.umkVerifier);
    const keys = await this.prisma.userKeys.update({
      where: { userId },
      data: { umkWrappedByRecovery: bytes(body.umkWrappedByRecovery) },
    });
    return toResponse(keys);
  }

  /**
   * Last resort when both passphrase and recovery code are lost. Requires a sign-in on this session
   * within the last 10 minutes. Personal entries were encrypted under the lost UMK and can never be
   * read again, so they are deleted with the keys.
   */
  async reset(userId: string, sessionId: string): Promise<void> {
    const session = await this.prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    if (Date.now() - session.createdAt.getTime() > RECENT_AUTH_MS) throw Errors.reauthRequired();
    const personal = await this.prisma.entry.findMany({
      where: { authorId: userId, scope: 'PERSONAL' },
      select: { id: true },
    });
    await this.media.deleteForEntries(personal.map((e) => e.id));
    await this.prisma.$transaction([
      this.prisma.entry.deleteMany({ where: { authorId: userId, scope: 'PERSONAL' } }),
      this.prisma.userKeys.deleteMany({ where: { userId } }),
      // Their copy of the couple key was wrapped with the lost UMK: the partner must re-share it.
      this.prisma.coupleMember.updateMany({
        where: { userId, leftAt: null },
        data: { wrappedCsk: null, sealedCsk: null },
      }),
    ]);
  }

  private async assertProof(userId: string, verifier: string): Promise<void> {
    const keys = await this.prisma.userKeys.findUnique({
      where: { userId },
      select: { umkVerifierHash: true },
    });
    if (!keys) throw Errors.keysNotSet();
    if (!safeEqual(keys.umkVerifierHash, sha256(verifier))) throw Errors.invalidKeyProof();
  }
}

function toResponse(k: UserKeys): KeysResponse {
  return {
    suite: k.suite,
    umkVersion: k.umkVersion,
    kdf: { salt: b64(k.kdfSalt), opsLimit: k.kdfOpsLimit, memLimit: k.kdfMemLimit },
    umkWrappedByPass: b64(k.umkWrappedByPass),
    umkWrappedByRecovery: b64(k.umkWrappedByRecovery),
    publicKey: b64(k.publicKey),
    privateKeyWrapped: b64(k.privateKeyWrapped),
    updatedAt: k.updatedAt.toISOString(),
  };
}
