import { Inject, Injectable, Logger } from '@nestjs/common';

import { mailLang, type Lang } from '../mail/templates.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** What goes over the wire to the push service. Never diary content — only who did what. */
export interface PushMessage {
  to: string;
  title: string;
  body: string;
  /** Opaque routing data for the app (ids only). */
  data: { type: 'shared-memory' | 'comment'; entryId: string };
  sound: 'default';
}

export interface PushTicket {
  status: 'ok' | 'error';
  details?: { error?: string };
}

/** Delivers pushes. Default: Expo push service. Tests swap in a recorder. */
export interface PushTransport {
  send(messages: PushMessage[]): Promise<PushTicket[]>;
}
export const PUSH_TRANSPORT = Symbol('PUSH_TRANSPORT');

export class ExpoPushTransport implements PushTransport {
  constructor(private readonly accessToken?: string) {}

  async send(messages: PushMessage[]): Promise<PushTicket[]> {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
      },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Expo push failed (${res.status})`);
    return ((await res.json()) as { data: PushTicket[] }).data;
  }
}

/**
 * Partner notifications (PRD US-S4). Copy is deliberately generic — the server can't read entries,
 * and lock screens are public. Failures never affect the request that triggered them.
 */
/** Content-free notification texts (names only — never diary content). */
const PUSH_TEXT: Record<
  Lang,
  { shared: (name: string) => string; comment: (name: string | null) => string }
> = {
  en: {
    shared: (name) => `${name} shared a new memory 💌`,
    comment: (name) => `${name ?? 'Your partner'} left a note on a memory`,
  },
  vi: {
    shared: (name) => `${name} vừa chia sẻ một kỷ niệm mới 💌`,
    comment: (name) => `${name ?? 'Người ấy'} vừa để lại lời nhắn trên một kỷ niệm`,
  },
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PUSH_TRANSPORT) private readonly transport: PushTransport,
  ) {}

  /** "<name> shared a new memory 💌" to the partner of `actorId`. */
  sharedMemory(actorId: string, entryId: string): Promise<void> {
    return this.toPartner(actorId, (name, lang) => PUSH_TEXT[lang].shared(name), {
      type: 'shared-memory',
      entryId,
    });
  }

  /** "<name> left a note on a memory" to the entry's author (if that isn't the commenter). */
  async comment(actorId: string, entryAuthorId: string, entryId: string): Promise<void> {
    if (actorId === entryAuthorId) return;
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { displayName: true },
    });
    await this.deliver(
      entryAuthorId,
      (lang) => PUSH_TEXT[lang].comment(actor?.displayName ?? null),
      {
        type: 'comment',
        entryId,
      },
    );
  }

  private async toPartner(
    actorId: string,
    text: (name: string, lang: Lang) => string,
    data: PushMessage['data'],
  ): Promise<void> {
    const me = await this.prisma.coupleMember.findFirst({
      where: { userId: actorId, leftAt: null },
      select: { coupleSpaceId: true, user: { select: { displayName: true } } },
    });
    if (!me) return;
    const partner = await this.prisma.coupleMember.findFirst({
      where: { coupleSpaceId: me.coupleSpaceId, leftAt: null, NOT: { userId: actorId } },
      select: { userId: true },
    });
    if (partner)
      await this.deliver(partner.userId, (lang) => text(me.user.displayName, lang), data);
  }

  /** Text is chosen in the recipient's language (their account setting). */
  private async deliver(
    userId: string,
    text: (lang: Lang) => string,
    data: PushMessage['data'],
  ): Promise<void> {
    try {
      const [devices, recipient] = await Promise.all([
        this.prisma.pushDevice.findMany({ where: { userId }, select: { token: true } }),
        this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }),
      ]);
      if (devices.length === 0) return;
      const body = text(mailLang(recipient?.locale));
      const messages = devices.map((d) => ({
        to: d.token,
        title: 'Limy',
        body,
        data,
        sound: 'default' as const,
      }));
      const tickets = await this.transport.send(messages);
      // Forget tokens the push service says are dead (app uninstalled, token rotated).
      const dead = tickets.flatMap((t, i) =>
        t.status === 'error' && t.details?.error === 'DeviceNotRegistered' ? [messages[i]!.to] : [],
      );
      if (dead.length) await this.prisma.pushDevice.deleteMany({ where: { token: { in: dead } } });
    } catch (err) {
      this.logger.warn({ err }, 'Push delivery failed');
    }
  }
}
