import {
  CONFIG_DEFINITIONS,
  CONFIG_KEYS,
  type ConfigKey,
  type ConfigValue,
  type PublicConfig,
} from '@limy/contracts';
import { Inject, Injectable } from '@nestjs/common';

import { Errors } from '../common/errors.js';
import { ENV, type Env } from '../config/env.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const CACHE_MS = 15_000;

/**
 * Runtime configuration (AppConfig table) with typed defaults from the contracts. Reads are cached
 * briefly; a change made through the admin dashboard applies to this instance immediately and to
 * others within CACHE_MS.
 */
@Injectable()
export class AppConfigService {
  private cache: { at: number; values: Map<string, unknown> } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private async values(): Promise<Map<string, unknown>> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.values;
    const rows = await this.prisma.appConfig.findMany({ where: { key: { in: CONFIG_KEYS } } });
    const values = new Map<string, unknown>();
    for (const row of rows) {
      const parsed = CONFIG_DEFINITIONS[row.key as ConfigKey].schema.safeParse(row.value);
      if (parsed.success) values.set(row.key, parsed.data); // invalid stored values fall back to defaults
    }
    this.cache = { at: Date.now(), values };
    return values;
  }

  async get<K extends ConfigKey>(key: K): Promise<ConfigValue<K>> {
    const values = await this.values();
    return (values.has(key) ? values.get(key) : CONFIG_DEFINITIONS[key].default) as ConfigValue<K>;
  }

  /** Stored rows, for the admin list. */
  rows() {
    return this.prisma.appConfig.findMany({ where: { key: { in: CONFIG_KEYS } } });
  }

  /** What a `null` value means for a key right now. */
  effective(key: ConfigKey, value: unknown): unknown {
    if (key === 'storage.quotaBytes') return value ?? this.env.STORAGE_QUOTA_BYTES;
    return value;
  }

  async quotaBytes(): Promise<number> {
    return (await this.get('storage.quotaBytes')) ?? this.env.STORAGE_QUOTA_BYTES;
  }

  /** Validate and store; returns the previous value. Call inside the audit transaction. */
  async set(
    tx: Prisma.TransactionClient,
    key: ConfigKey,
    raw: unknown,
    adminId: string,
  ): Promise<{ previous: unknown; value: unknown }> {
    const parsed = CONFIG_DEFINITIONS[key].schema.safeParse(raw);
    if (!parsed.success)
      throw Errors.invalidConfig(parsed.error.issues[0]?.message ?? 'Invalid value');
    const previous = await this.get(key);
    const value = parsed.data === null ? Prisma.JsonNull : (parsed.data as Prisma.InputJsonValue);
    await tx.appConfig.upsert({
      where: { key },
      create: { key, value, updatedById: adminId },
      update: { value, updatedById: adminId },
    });
    this.cache = null;
    return { previous, value: parsed.data };
  }

  async publicConfig(): Promise<PublicConfig> {
    const [signups, message, films] = await Promise.all([
      this.get('signups.enabled'),
      this.get('app.maintenanceMessage'),
      this.get('features.memoryFilms'),
    ]);
    return {
      signupsOpen: signups,
      maintenanceMessage: message.trim() ? message.trim() : null,
      features: { memoryFilms: films },
    };
  }
}
