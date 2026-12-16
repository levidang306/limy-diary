import {
  INVITE_TTL_DAYS,
  MAX_INVITE_ATTEMPTS,
  type AcceptInviteRequest,
  type CoupleEntryKeysResponse,
  type CoupleSpaceResponse,
  type CreateCoupleRequest,
  type CreateInviteRequest,
  type InviteInfo,
  type MemberAvatar,
  type ReshareKeyRequest,
  type RotateCoupleKeyRequest,
  type SetAvatarRequest,
  type StoreMyKeyRequest,
  type UpdateCoupleProfileRequest,
} from '@limy/contracts';
import { Injectable } from '@nestjs/common';

import { Errors } from '../common/errors.js';
import { safeEqual, sha256 } from '../common/secure-random.js';
import type { CoupleMember, Prisma } from '../generated/prisma/client.js';
import { MediaService } from '../media/media.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const bytes = (b64: string) => Buffer.from(b64, 'base64url');
const b64 = (buf: Uint8Array | null | undefined) =>
  buf ? Buffer.from(buf).toString('base64url') : null;
type Tx = Prisma.TransactionClient;

/**
 * Couple spaces: two people, one shared key. Every method resolves the caller's *active* membership
 * itself — nothing about a space is reachable by id from outside it.
 */
@Injectable()
export class CouplesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  private async requireReady(userId: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { emailVerifiedAt: true, keys: { select: { userId: true } } },
    });
    if (!user.emailVerifiedAt) throw Errors.emailNotVerified();
    if (!user.keys) throw Errors.keysNotSet();
  }

  /** The caller's active membership (and its space), or NO_COUPLE. */
  private async membership(userId: string, tx: Tx = this.prisma) {
    const member = await tx.coupleMember.findFirst({
      where: { userId, leftAt: null, coupleSpace: { status: 'ACTIVE' } },
      include: { coupleSpace: true },
    });
    if (!member) throw Errors.noCouple();
    return member;
  }

  async current(userId: string): Promise<CoupleSpaceResponse> {
    const me = await this.membership(userId);
    const space = me.coupleSpace;
    const [members, invite] = await Promise.all([
      this.prisma.coupleMember.findMany({
        where: { coupleSpaceId: space.id, leftAt: null },
        orderBy: { joinedAt: 'asc' },
        include: {
          user: {
            select: {
              displayName: true,
              avatarMediaId: true,
              avatarKeyPersonal: true,
              avatarKeyShared: true,
              avatarCskVersion: true,
              avatarMedia: {
                select: {
                  id: true,
                  status: true,
                  objectKey: true,
                  thumbKey: true,
                  thumbSize: true,
                },
              },
              keys: { select: { publicKey: true, umkVersion: true } },
            },
          },
        },
      }),
      this.prisma.coupleInvite.findFirst({
        where: { coupleSpaceId: space.id, status: 'PENDING', expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const memberDtos = await Promise.all(
      members.map(async (m) => {
        let avatar: MemberAvatar | null = null;
        const av = m.user.avatarMedia;
        if (av && av.status === 'READY') {
          if (m.userId === userId && m.user.avatarKeyPersonal) {
            const urls = await this.media.presignAvatarUrls(av);
            avatar = {
              mediaId: av.id,
              ...urls,
              wrappedKey: b64(m.user.avatarKeyPersonal)!,
              wrapKeyVersion: m.user.keys?.umkVersion ?? 1,
              keyScope: 'PERSONAL',
            };
          } else if (
            m.user.avatarKeyShared &&
            m.user.avatarCskVersion &&
            m.user.avatarCskVersion === space.cskVersion
          ) {
            const urls = await this.media.presignAvatarUrls(av);
            avatar = {
              mediaId: av.id,
              ...urls,
              wrappedKey: b64(m.user.avatarKeyShared)!,
              wrapKeyVersion: m.user.avatarCskVersion,
              keyScope: 'SHARED',
            };
          }
        }
        return {
          userId: m.userId,
          displayName: m.user.displayName,
          role: m.role,
          joinedAt: m.joinedAt.toISOString(),
          publicKey: b64(m.user.keys?.publicKey),
          keyStatus: keyStatus(m),
          avatar,
        };
      }),
    );

    return {
      space: {
        id: space.id,
        cskVersion: space.cskVersion,
        profileCipher: b64(space.profileCipher),
        needsKeyRotation: space.needsKeyRotation,
        createdAt: space.createdAt.toISOString(),
      },
      me: {
        role: me.role,
        joinedAt: me.joinedAt.toISOString(),
        cskVersion: me.cskVersion,
        wrappedCsk: b64(me.wrappedCsk),
        sealedCsk: b64(me.sealedCsk),
      },
      members: memberDtos,
      invite: invite
        ? { lookupId: invite.lookupId, expiresAt: invite.expiresAt.toISOString() }
        : null,
    };
  }

  /** Fetch the caller's own encrypted avatar (even when not in a couple space). */
  async getMyAvatar(userId: string): Promise<MemberAvatar | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        avatarKeyPersonal: true,
        keys: { select: { umkVersion: true } },
        avatarMedia: {
          select: { id: true, status: true, objectKey: true, thumbKey: true, thumbSize: true },
        },
      },
    });
    if (!user?.avatarMedia || user.avatarMedia.status !== 'READY' || !user.avatarKeyPersonal) {
      return null;
    }
    const urls = await this.media.presignAvatarUrls(user.avatarMedia);
    return {
      mediaId: user.avatarMedia.id,
      ...urls,
      wrappedKey: b64(user.avatarKeyPersonal)!,
      wrapKeyVersion: user.keys?.umkVersion ?? 1,
      keyScope: 'PERSONAL',
    };
  }

  /** Set or replace the caller's encrypted avatar portrait. */
  async setMyAvatar(userId: string, body: SetAvatarRequest): Promise<MemberAvatar> {
    const media = await this.prisma.media.findFirst({
      where: { id: body.mediaId, ownerId: userId, status: 'READY', kind: 'AVATAR' },
      select: { id: true, objectKey: true, thumbKey: true, thumbSize: true },
    });
    if (!media) throw Errors.invalidMedia();

    if (body.wrappedKeyShared) {
      const me = await this.membership(userId);
      if (!body.cskVersion || body.cskVersion !== me.coupleSpace.cskVersion) {
        throw Errors.staleKeyVersion();
      }
    }

    const prev = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarMediaId: true, keys: { select: { umkVersion: true } } },
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        avatarMediaId: media.id,
        avatarKeyPersonal: bytes(body.wrappedKeyPersonal),
        avatarKeyShared: body.wrappedKeyShared ? bytes(body.wrappedKeyShared) : null,
        avatarCskVersion: body.wrappedKeyShared ? (body.cskVersion ?? null) : null,
      },
    });

    if (prev?.avatarMediaId && prev.avatarMediaId !== media.id) {
      await this.media.deleteByIds([prev.avatarMediaId]);
    }

    const urls = await this.media.presignAvatarUrls(media);
    return {
      mediaId: media.id,
      ...urls,
      wrappedKey: body.wrappedKeyPersonal,
      wrapKeyVersion: prev?.keys?.umkVersion ?? 1,
      keyScope: 'PERSONAL',
    };
  }

  /** Remove the caller's encrypted avatar portrait and delete its encrypted objects. */
  async clearMyAvatar(userId: string): Promise<void> {
    const prev = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarMediaId: true },
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        avatarMediaId: null,
        avatarKeyPersonal: null,
        avatarKeyShared: null,
        avatarCskVersion: null,
      },
    });
    if (prev?.avatarMediaId) {
      await this.media.deleteByIds([prev.avatarMediaId]);
    }
  }

  async create(userId: string, body: CreateCoupleRequest): Promise<CoupleSpaceResponse> {
    await this.requireReady(userId);
    try {
      await this.prisma.$transaction(async (tx) => {
        if (
          await tx.coupleMember.count({
            where: { userId, leftAt: null, coupleSpace: { status: 'ACTIVE' } },
          })
        ) {
          throw Errors.alreadyInCouple();
        }
        await tx.coupleSpace.create({
          data: {
            id: body.id,
            createdById: userId,
            profileCipher: body.profileCipher ? bytes(body.profileCipher) : null,
            members: {
              create: { userId, role: 'OWNER', wrappedCsk: bytes(body.wrappedCsk), cskVersion: 1 },
            },
          },
        });
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') throw Errors.alreadyInCouple();
      throw err;
    }
    return this.current(userId);
  }

  /** One live invite per space; creating a new one revokes the previous. */
  async createInvite(
    userId: string,
    body: CreateInviteRequest,
  ): Promise<{ lookupId: string; expiresAt: string }> {
    const me = await this.membership(userId);
    const space = me.coupleSpace;
    if (space.needsKeyRotation) throw Errors.keyRotationRequired();
    if (
      (await this.prisma.coupleMember.count({
        where: { coupleSpaceId: space.id, leftAt: null },
      })) >= 2
    ) {
      throw Errors.coupleFull();
    }
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
    try {
      await this.prisma.$transaction([
        this.prisma.coupleInvite.updateMany({
          where: { coupleSpaceId: space.id, status: 'PENDING' },
          data: { status: 'REVOKED', wrappedCsk: null },
        }),
        this.prisma.coupleInvite.create({
          data: {
            coupleSpaceId: space.id,
            lookupId: body.lookupId,
            createdById: userId,
            cskVersion: space.cskVersion,
            kdfSalt: bytes(body.kdfSalt),
            wrappedCsk: bytes(body.wrappedCsk),
            proofHash: sha256(body.proof),
            expiresAt,
          },
        }),
      ]);
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') throw Errors.inviteCodeTaken();
      throw err;
    }
    return { lookupId: body.lookupId, expiresAt: expiresAt.toISOString() };
  }

  async revokeInvites(userId: string): Promise<void> {
    const me = await this.membership(userId);
    await this.prisma.coupleInvite.updateMany({
      where: { coupleSpaceId: me.coupleSpaceId, status: 'PENDING' },
      data: { status: 'REVOKED', wrappedCsk: null },
    });
  }

  /** Pending, unexpired invite by lookup id (expired ones are retired on sight). */
  private async pendingInvite(lookupId: string, tx: Tx = this.prisma) {
    const invite = await tx.coupleInvite.findFirst({
      where: { lookupId, status: 'PENDING' },
      include: {
        coupleSpace: {
          include: {
            members: {
              where: { leftAt: null },
              include: { user: { select: { displayName: true } } },
            },
          },
        },
      },
    });
    if (!invite) throw Errors.inviteNotFound();
    if (invite.expiresAt <= new Date() || invite.coupleSpace.status !== 'ACTIVE') {
      await tx.coupleInvite.update({
        where: { id: invite.id },
        data: { status: 'EXPIRED', wrappedCsk: null },
      });
      throw Errors.inviteExpired();
    }
    return invite;
  }

  async inviteInfo(lookupId: string): Promise<InviteInfo> {
    const invite = await this.pendingInvite(lookupId);
    const inviter = invite.coupleSpace.members.find((m) => m.userId === invite.createdById);
    return {
      lookupId,
      spaceId: invite.coupleSpaceId,
      inviterName: inviter?.user.displayName ?? 'Your partner',
      expiresAt: invite.expiresAt.toISOString(),
      kdfSalt: b64(invite.kdfSalt)!,
      wrappedCsk: b64(invite.wrappedCsk)!,
      cskVersion: invite.cskVersion,
    };
  }

  /** Wrong proofs count against the invite; after MAX_INVITE_ATTEMPTS it is revoked. */
  private async checkProof(inviteId: string, proofHash: string, proof: string): Promise<void> {
    if (safeEqual(proofHash, sha256(proof))) return;
    const updated = await this.prisma.coupleInvite.update({
      where: { id: inviteId },
      data: { failedAttempts: { increment: 1 } },
    });
    if (updated.failedAttempts >= MAX_INVITE_ATTEMPTS) {
      await this.prisma.coupleInvite.update({
        where: { id: inviteId },
        data: { status: 'REVOKED', wrappedCsk: null },
      });
    }
    throw Errors.invalidInviteProof();
  }

  async accept(
    userId: string,
    lookupId: string,
    body: AcceptInviteRequest,
  ): Promise<CoupleSpaceResponse> {
    await this.requireReady(userId);
    const invite = await this.pendingInvite(lookupId);
    if (
      invite.createdById === userId ||
      invite.coupleSpace.members.some((m) => m.userId === userId)
    ) {
      throw Errors.ownInvite();
    }
    await this.checkProof(invite.id, invite.proofHash, body.proof);
    try {
      await this.prisma.$transaction(async (tx) => {
        const fresh = await this.pendingInvite(lookupId, tx);
        if (fresh.id !== invite.id) throw Errors.inviteNotFound();
        if (fresh.cskVersion !== fresh.coupleSpace.cskVersion) throw Errors.inviteExpired();
        if (fresh.coupleSpace.members.length >= 2) throw Errors.coupleFull();
        if (
          await tx.coupleMember.count({
            where: { userId, leftAt: null, coupleSpace: { status: 'ACTIVE' } },
          })
        ) {
          throw Errors.alreadyInCouple();
        }
        await tx.coupleMember.create({
          data: {
            coupleSpaceId: fresh.coupleSpaceId,
            userId,
            role: 'MEMBER',
            wrappedCsk: bytes(body.wrappedCsk),
            cskVersion: fresh.cskVersion,
          },
        });
        // Conditional on still being PENDING: two simultaneous accepts can't both win.
        const done = await tx.coupleInvite.updateMany({
          where: { id: fresh.id, status: 'PENDING' },
          data: {
            status: 'ACCEPTED',
            wrappedCsk: null,
            respondedById: userId,
            respondedAt: new Date(),
          },
        });
        if (done.count !== 1) throw Errors.inviteNotFound();
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') throw Errors.alreadyInCouple();
      throw err;
    }
    return this.current(userId);
  }

  async decline(userId: string, lookupId: string, proof: string): Promise<void> {
    const invite = await this.pendingInvite(lookupId);
    if (invite.createdById === userId) throw Errors.ownInvite();
    await this.checkProof(invite.id, invite.proofHash, proof);
    await this.prisma.coupleInvite.updateMany({
      where: { id: invite.id, status: 'PENDING' },
      data: {
        status: 'DECLINED',
        wrappedCsk: null,
        respondedById: userId,
        respondedAt: new Date(),
      },
    });
  }

  async updateProfile(
    userId: string,
    body: UpdateCoupleProfileRequest,
  ): Promise<CoupleSpaceResponse> {
    const me = await this.membership(userId);
    const res = await this.prisma.coupleSpace.updateMany({
      where: { id: me.coupleSpaceId, cskVersion: body.cskVersion },
      data: { profileCipher: bytes(body.profileCipher) },
    });
    if (res.count !== 1) throw Errors.staleKeyVersion();
    return this.current(userId);
  }

  /**
   * Leave immediately; no approval needed (SECURITY.md §10). The leaver loses access at once; what
   * they already decrypted can't be revoked. The remaining member must rotate the key before
   * inviting anyone; an emptied space is archived.
   */
  async leave(userId: string): Promise<void> {
    const me = await this.membership(userId);
    await this.prisma.$transaction(async (tx) => {
      await tx.coupleMember.update({
        where: { id: me.id },
        data: { leftAt: new Date(), wrappedCsk: null, sealedCsk: null },
      });
      await tx.coupleInvite.updateMany({
        where: { coupleSpaceId: me.coupleSpaceId, status: 'PENDING' },
        data: { status: 'REVOKED', wrappedCsk: null },
      });
      const remaining = await tx.coupleMember.count({
        where: { coupleSpaceId: me.coupleSpaceId, leftAt: null },
      });
      await tx.coupleSpace.update({
        where: { id: me.coupleSpaceId },
        data:
          remaining === 0
            ? { status: 'ARCHIVED', archivedAt: new Date() }
            : { needsKeyRotation: true },
      });
    });
  }

  /** Move to a fresh CSK. Only while alone (otherwise the partner would be locked out). */
  async rotate(userId: string, body: RotateCoupleKeyRequest): Promise<CoupleSpaceResponse> {
    const me = await this.membership(userId);
    if (
      (await this.prisma.coupleMember.count({
        where: { coupleSpaceId: me.coupleSpaceId, leftAt: null },
      })) > 1
    ) {
      throw Errors.partnerPresent();
    }
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.coupleSpace.updateMany({
        where: { id: me.coupleSpaceId, cskVersion: body.fromVersion },
        data: {
          cskVersion: { increment: 1 },
          needsKeyRotation: false,
          profileCipher: body.profileCipher ? bytes(body.profileCipher) : null,
        },
      });
      if (res.count !== 1) throw Errors.staleKeyVersion();
      // Every shared entry (any author, drafts and deleted included) must move to the new key —
      // otherwise it would stay readable only with the old CSK the leaver may still hold.
      const shared = await tx.entry.findMany({
        where: { coupleSpaceId: me.coupleSpaceId, scope: 'SHARED' },
        select: { id: true },
      });
      const expected = new Set(shared.map((e) => e.id));
      const given = new Set(body.rewraps.map((r) => r.entryId));
      if (expected.size !== given.size || [...expected].some((id) => !given.has(id))) {
        throw Errors.rewrapIncomplete();
      }
      for (const r of body.rewraps) {
        await tx.entry.update({
          where: { id: r.entryId },
          data: { wrappedDek: bytes(r.wrappedDek), wrapKeyVersion: body.fromVersion + 1 },
        });
      }
      await tx.coupleMember.update({
        where: { id: me.id },
        data: {
          wrappedCsk: bytes(body.wrappedCsk),
          cskVersion: body.fromVersion + 1,
          sealedCsk: null,
        },
      });
      // Any outstanding invite carried the old key.
      await tx.coupleInvite.updateMany({
        where: { coupleSpaceId: me.coupleSpaceId, status: 'PENDING' },
        data: { status: 'REVOKED', wrappedCsk: null },
      });
    });
    return this.current(userId);
  }

  /** Wrapped DEKs of every shared entry in the caller's space — input for re-wrapping during rotation. */
  async entryKeys(userId: string): Promise<CoupleEntryKeysResponse> {
    const me = await this.membership(userId);
    const rows = await this.prisma.entry.findMany({
      where: { coupleSpaceId: me.coupleSpaceId, scope: 'SHARED' },
      select: { id: true, wrappedDek: true, wrapKeyVersion: true },
    });
    return {
      cskVersion: me.coupleSpace.cskVersion,
      items: rows.map((r) => ({
        entryId: r.id,
        wrappedDek: b64(r.wrappedDek)!,
        wrapKeyVersion: r.wrapKeyVersion,
      })),
    };
  }

  /** Hand the CSK to a partner who reset their diary (sealed to their new identity key). */
  async reshare(userId: string, body: ReshareKeyRequest): Promise<void> {
    const me = await this.membership(userId);
    if (!me.wrappedCsk) throw Errors.reshareNotNeeded(); // can't share what you don't hold
    const target = await this.prisma.coupleMember.findFirst({
      where: {
        coupleSpaceId: me.coupleSpaceId,
        userId: body.userId,
        leftAt: null,
        NOT: { userId },
      },
    });
    if (!target) throw Errors.notFound('Member');
    if (target.wrappedCsk) throw Errors.reshareNotNeeded();
    if (body.cskVersion !== me.coupleSpace.cskVersion) throw Errors.staleKeyVersion();
    await this.prisma.coupleMember.update({
      where: { id: target.id },
      data: { sealedCsk: bytes(body.sealedCsk), cskVersion: body.cskVersion },
    });
  }

  /** Store the caller's own UMK-wrapped copy of the current CSK (after opening a re-share). */
  async storeMyKey(userId: string, body: StoreMyKeyRequest): Promise<CoupleSpaceResponse> {
    const me = await this.membership(userId);
    if (body.cskVersion !== me.coupleSpace.cskVersion) throw Errors.staleKeyVersion();
    await this.prisma.coupleMember.update({
      where: { id: me.id },
      data: { wrappedCsk: bytes(body.wrappedCsk), cskVersion: body.cskVersion, sealedCsk: null },
    });
    return this.current(userId);
  }
}

function keyStatus(
  m: Pick<CoupleMember, 'wrappedCsk' | 'sealedCsk'>,
): 'OK' | 'NEEDS_RESHARE' | 'RESHARED' {
  if (m.wrappedCsk) return 'OK';
  return m.sealedCsk ? 'RESHARED' : 'NEEDS_RESHARE';
}
