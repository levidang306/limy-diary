import { readFileSync } from 'node:fs';

import type { LiveResponse, ReadyResponse, VersionResponse } from '@limy/contracts';
import { Controller, Get, HttpCode, HttpStatus, Inject, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';

import { Public } from '../auth/actor.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
  version: string;
};

@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Liveness: the process is up. Never touches dependencies. */
  @Get('live')
  @HttpCode(HttpStatus.OK)
  live(): LiveResponse {
    return { status: 'ok' };
  }

  /** Readiness: dependencies reachable. 503 when not ready so load balancers stop routing. */
  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response): Promise<ReadyResponse> {
    const t0 = performance.now();
    let database: ReadyResponse['checks'][string];
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = { status: 'ok', latencyMs: Math.round(performance.now() - t0) };
    } catch {
      database = { status: 'down', error: 'database unreachable' };
    }
    const status = database.status === 'ok' ? 'ok' : 'down';
    if (status !== 'ok') res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return { status, checks: { database } };
  }

  @Get('version')
  version(): VersionResponse {
    return {
      name: 'limy-api',
      version: pkg.version,
      commit: this.env.GIT_COMMIT ?? null,
      node: process.version,
    };
  }
}
