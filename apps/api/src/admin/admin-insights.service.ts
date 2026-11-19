import { readFileSync } from 'node:fs';

import type { AdminOverview, AdminStorage, AdminSystem } from '@limy/contracts';
import { Inject, Injectable } from '@nestjs/common';

import { AppConfigService } from '../app-config/app-config.service.js';
import { requestMetrics } from '../common/metrics.js';
import { ENV, type Env } from '../config/env.js';
import { Prisma } from '../generated/prisma/client.js';
import { StorageService } from '../media/storage.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAYS = 30;
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
  version: string;
};

type DayCount = { d: string; n: bigint | number };

/** UTC day keys, oldest first, ending today. */
function lastDays(n = DAYS, now = new Date()): string[] {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: n }, (_, i) =>
    new Date(today - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10),
  );
}

/** Timestamp columns are UTC `timestamp(3)`: compare against a UTC literal, not a timestamptz. */
const utc = (day: string) => Prisma.sql`${`${day} 00:00:00`}::timestamp`;

function align(days: string[], rows: DayCount[]): number[] {
  const by = new Map(rows.map((r) => [r.d, Number(r.n)]));
  return days.map((d) => by.get(d) ?? 0);
}

/**
 * Aggregates for the dashboard, computed from existing tables (no content, no per-entry data).
 * Fine at beta scale; move to nightly rollups once tables reach millions of rows.
 */
@Injectable()
export class AdminInsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: AppConfigService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async overview(): Promise<AdminOverview> {
    const days = lastDays();
    const from = utc(days[0]!);
    const [
      statuses,
      verified,
      withKeys,
      active,
      couples,
      entryGroups,
      recent,
      media,
      signups,
      entries,
      formed,
    ] = await Promise.all([
      this.prisma.user.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.user.count({
        where: { emailVerifiedAt: { not: null }, status: { not: 'DELETED' } },
      }),
      this.prisma.userKeys.count(),
      this.prisma.$queryRaw<{ day: bigint; week: bigint; month: bigint }[]>`
          SELECT
            count(DISTINCT "userId") FILTER (WHERE "lastUsedAt" >= (now() AT TIME ZONE 'UTC') - interval '1 day') AS day,
            count(DISTINCT "userId") FILTER (WHERE "lastUsedAt" >= (now() AT TIME ZONE 'UTC') - interval '7 days') AS week,
            count(DISTINCT "userId") AS month
          FROM "Session" WHERE "lastUsedAt" >= (now() AT TIME ZONE 'UTC') - interval '30 days'`,
      this.prisma.coupleSpace.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.entry.groupBy({
        by: ['scope'],
        where: { status: 'PUBLISHED', deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.$queryRaw<{ n: bigint }[]>`
          SELECT count(*) AS n FROM "Entry"
          WHERE status = 'PUBLISHED' AND "deletedAt" IS NULL AND "createdAt" >= ${from}`,
      this.prisma.media.aggregate({
        where: { status: 'READY' },
        _sum: { byteSize: true, thumbSize: true },
        _count: { _all: true },
      }),
      this.prisma.$queryRaw<DayCount[]>`
          SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS d, count(*) AS n
          FROM "User" WHERE "createdAt" >= ${from} GROUP BY 1`,
      this.prisma.$queryRaw<(DayCount & { scope: string })[]>`
          SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS d, scope::text AS scope, count(*) AS n
          FROM "Entry" WHERE status = 'PUBLISHED' AND "createdAt" >= ${from} GROUP BY 1, 2`,
      this.prisma.$queryRaw<DayCount[]>`
          SELECT to_char(date_trunc('day', "joinedAt"), 'YYYY-MM-DD') AS d, count(*) AS n
          FROM "CoupleMember" WHERE role = 'MEMBER' AND "joinedAt" >= ${from} GROUP BY 1`,
    ]);

    const byStatus = (s: string) => statuses.find((g) => g.status === s)?._count._all ?? 0;
    const a = active[0];
    return {
      generatedAt: new Date().toISOString(),
      users: {
        total: byStatus('ACTIVE') + byStatus('SUSPENDED') + byStatus('PENDING_DELETION'),
        active: byStatus('ACTIVE'),
        suspended: byStatus('SUSPENDED'),
        pendingDeletion: byStatus('PENDING_DELETION'),
        verified,
        withDiaryKeys: withKeys,
      },
      activeUsers: {
        day: Number(a?.day ?? 0),
        week: Number(a?.week ?? 0),
        month: Number(a?.month ?? 0),
      },
      couples: {
        active: couples.find((c) => c.status === 'ACTIVE')?._count._all ?? 0,
        total: couples.reduce((n, c) => n + c._count._all, 0),
      },
      entries: {
        personal: entryGroups.find((g) => g.scope === 'PERSONAL')?._count._all ?? 0,
        shared: entryGroups.find((g) => g.scope === 'SHARED')?._count._all ?? 0,
        last30Days: Number(recent[0]?.n ?? 0),
      },
      storage: {
        bytes: (media._sum.byteSize ?? 0) + (media._sum.thumbSize ?? 0),
        photos: media._count._all,
      },
      daily: {
        days,
        signups: align(days, signups),
        personalEntries: align(
          days,
          entries.filter((e) => e.scope === 'PERSONAL'),
        ),
        sharedEntries: align(
          days,
          entries.filter((e) => e.scope === 'SHARED'),
        ),
        couplesFormed: align(days, formed),
      },
    };
  }

  async storageStats(includePeople: boolean): Promise<AdminStorage> {
    const days = lastDays();
    const [ready, pending, daily, perUser, people, quotaBytes] = await Promise.all([
      this.prisma.media.aggregate({
        where: { status: 'READY' },
        _sum: { byteSize: true, thumbSize: true },
        _count: { _all: true },
      }),
      this.prisma.media.aggregate({
        where: { status: 'PENDING' },
        _sum: { byteSize: true, thumbSize: true },
      }),
      this.prisma.$queryRaw<DayCount[]>`
        SELECT to_char(date_trunc('day', "readyAt"), 'YYYY-MM-DD') AS d,
               sum("byteSize" + "thumbSize")::bigint AS n
        FROM "Media" WHERE status = 'READY' AND "readyAt" >= ${utc(days[0]!)} GROUP BY 1`,
      this.prisma.$queryRaw<{ ownerId: string; bytes: bigint; photos: bigint }[]>`
        SELECT "ownerId", sum("byteSize" + "thumbSize")::bigint AS bytes, count(*) AS photos
        FROM "Media" GROUP BY 1 ORDER BY bytes DESC`,
      this.prisma.user.count({ where: { status: { not: 'DELETED' } } }),
      this.config.quotaBytes(),
    ]);

    const bands = [
      { label: 'Under 10%', max: 0.1 },
      { label: '10–50%', max: 0.5 },
      { label: '50–90%', max: 0.9 },
      { label: '90% or more', max: Infinity },
    ];
    const distribution = [
      { label: 'No photos', users: Math.max(0, people - perUser.length) },
      ...bands.map((b, i) => ({
        label: b.label,
        users: perUser.filter((u) => {
          const share = Number(u.bytes) / quotaBytes;
          return share < b.max && share >= (i === 0 ? 0 : bands[i - 1]!.max);
        }).length,
      })),
    ];

    let topUsers: AdminStorage['topUsers'] = null;
    if (includePeople) {
      const top = perUser.slice(0, 10);
      const emails = await this.prisma.user.findMany({
        where: { id: { in: top.map((t) => t.ownerId) } },
        select: { id: true, email: true },
      });
      topUsers = top.map((t) => ({
        id: t.ownerId,
        email: emails.find((e) => e.id === t.ownerId)?.email ?? '—',
        bytes: Number(t.bytes),
        photos: Number(t.photos),
      }));
    }

    return {
      totalBytes: (ready._sum.byteSize ?? 0) + (ready._sum.thumbSize ?? 0),
      photos: ready._count._all,
      pendingBytes: (pending._sum.byteSize ?? 0) + (pending._sum.thumbSize ?? 0),
      quotaBytes,
      daily: { days, bytes: align(days, daily) },
      distribution,
      topUsers,
    };
  }

  async system(): Promise<AdminSystem> {
    const t0 = performance.now();
    let database: AdminSystem['database'];
    try {
      const [{ size }] = await this.prisma.$queryRaw<{ size: bigint }[]>`
        SELECT pg_database_size(current_database()) AS size`;
      database = {
        status: 'ok',
        latencyMs: Math.round(performance.now() - t0),
        sizeBytes: Number(size),
      };
    } catch {
      database = { status: 'down', latencyMs: null, sizeBytes: null };
    }
    const t1 = performance.now();
    const s3 = await this.storage.ping();
    const mem = process.memoryUsage();
    return {
      version: pkg.version,
      commit: this.env.GIT_COMMIT ?? null,
      node: process.version,
      environment: this.env.NODE_ENV,
      startedAt: requestMetrics.startedAt.toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      database,
      objectStorage: s3
        ? { status: 'ok', latencyMs: Math.round(performance.now() - t1) }
        : { status: 'down', latencyMs: null },
      memory: { rssBytes: mem.rss, heapUsedBytes: mem.heapUsed },
      requests: { total: requestMetrics.total, serverErrors: requestMetrics.serverErrors },
    };
  }
}
