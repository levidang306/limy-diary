import type { Comment as CommentDto, CreateCommentRequest, ReactionKind } from '@limy/contracts';
import { Injectable } from '@nestjs/common';

import { Errors } from '../common/errors.js';
import { EntriesService } from '../entries/entries.service.js';
import type { Comment } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const b64 = (buf: Uint8Array) => Buffer.from(buf).toString('base64url');
const toDto = (c: Comment): CommentDto => ({
  id: c.id,
  entryId: c.entryId,
  authorId: c.authorId,
  ciphertext: b64(c.ciphertext),
  createdAt: c.createdAt.toISOString(),
  editedAt: c.editedAt?.toISOString() ?? null,
});

/** Reactions and comments — only on published shared entries of the caller's current couple space. */
@Injectable()
export class SocialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entries: EntriesService,
    private readonly notifications: NotificationsService,
  ) {}

  async react(actorId: string, entryId: string, kind: ReactionKind): Promise<void> {
    await this.entries.requireSharedReadable(actorId, entryId);
    await this.prisma.reaction.upsert({
      where: { entryId_userId_kind: { entryId, userId: actorId, kind } },
      create: { entryId, userId: actorId, kind },
      update: {},
    });
    // No push for reactions: a gentle signal shouldn't buzz a phone.
  }

  async unreact(actorId: string, entryId: string, kind: ReactionKind): Promise<void> {
    await this.entries.requireSharedReadable(actorId, entryId);
    await this.prisma.reaction.deleteMany({ where: { entryId, userId: actorId, kind } });
  }

  async list(actorId: string, entryId: string): Promise<{ items: CommentDto[] }> {
    await this.entries.requireSharedReadable(actorId, entryId);
    const rows = await this.prisma.comment.findMany({
      where: { entryId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
    return { items: rows.map(toDto) };
  }

  async create(actorId: string, entryId: string, body: CreateCommentRequest): Promise<CommentDto> {
    const entry = await this.entries.requireSharedReadable(actorId, entryId);
    const existing = await this.prisma.comment.findUnique({ where: { id: body.id } });
    if (existing) {
      if (
        existing.authorId === actorId &&
        existing.entryId === entryId &&
        b64(existing.ciphertext) === body.ciphertext
      )
        return toDto(existing);
      throw Errors.entryExists();
    }
    const comment = await this.prisma.comment.create({
      data: {
        id: body.id,
        entryId,
        authorId: actorId,
        ciphertext: Buffer.from(body.ciphertext, 'base64url'),
      },
    });
    await this.notifications.comment(actorId, entry.authorId, entryId);
    return toDto(comment);
  }

  /** Only the comment's author can edit it, and only while they can still see the entry. */
  async update(actorId: string, commentId: string, ciphertext: string): Promise<CommentDto> {
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, authorId: actorId, deletedAt: null },
    });
    if (!comment) throw Errors.notFound('Comment');
    await this.entries.requireSharedReadable(actorId, comment.entryId);
    return toDto(
      await this.prisma.comment.update({
        where: { id: commentId },
        data: { ciphertext: Buffer.from(ciphertext, 'base64url'), editedAt: new Date() },
      }),
    );
  }

  /** The comment's author or the entry's author may remove it. The ciphertext is erased. */
  async remove(actorId: string, commentId: string): Promise<void> {
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, deletedAt: null },
      include: { entry: true },
    });
    if (!comment) throw Errors.notFound('Comment');
    await this.entries.requireSharedReadable(actorId, comment.entryId); // 404 for outsiders
    if (comment.authorId !== actorId && comment.entry.authorId !== actorId)
      throw Errors.notFound('Comment');
    await this.prisma.comment.update({
      where: { id: commentId },
      data: { deletedAt: new Date(), ciphertext: Buffer.alloc(0) },
    });
  }
}
