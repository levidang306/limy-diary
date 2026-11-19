import {
  ADMIN_SESSION_COOKIE,
  adminEnrollFinishRequestSchema,
  adminEnrollStartRequestSchema,
  adminEnrollStartResponseSchema,
  adminLoginRequestSchema,
  adminMeSchema,
  type AdminEnrollStartResponse,
  type AdminMe,
} from '@limy/contracts';
import { Body, Get, HttpCode, HttpStatus, Inject, Post, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { z } from 'zod';

import { ENV, type Env } from '../config/env.js';
import {
  AdminController,
  AdminPublic,
  type AdminActor,
  AnyAdmin,
  ClientIp,
  CurrentAdmin,
} from './admin-actor.js';
import { type AdminLogin, AdminAuthService } from './admin-auth.service.js';

const MINUTE = 60_000;

@AdminController('auth')
export class AdminAuthController {
  constructor(
    private readonly auth: AdminAuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @AdminPublic()
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @Post('login')
  @HttpCode(HttpStatus.NO_CONTENT)
  async login(
    @Body({ schema: adminLoginRequestSchema }) body: z.output<typeof adminLoginRequestSchema>,
    @ClientIp() ip: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    this.setCookie(res, await this.auth.login(body, ip));
  }

  @AnyAdmin()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @CurrentAdmin() admin: AdminActor,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(admin);
    res.clearCookie(ADMIN_SESSION_COOKIE, this.cookieOptions());
  }

  @AnyAdmin()
  @Get('me')
  async me(@CurrentAdmin() admin: AdminActor): Promise<AdminMe> {
    return adminMeSchema.parse(await this.auth.me(admin));
  }

  @AdminPublic()
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @Post('enroll/start')
  @HttpCode(HttpStatus.OK)
  async enrollStart(
    @Body({ schema: adminEnrollStartRequestSchema })
    body: z.output<typeof adminEnrollStartRequestSchema>,
    @ClientIp() ip: string | undefined,
  ): Promise<AdminEnrollStartResponse> {
    return adminEnrollStartResponseSchema.parse(await this.auth.enrollStart(body.token, ip));
  }

  @AdminPublic()
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @Post('enroll/finish')
  @HttpCode(HttpStatus.NO_CONTENT)
  async enrollFinish(
    @Body({ schema: adminEnrollFinishRequestSchema })
    body: z.output<typeof adminEnrollFinishRequestSchema>,
    @ClientIp() ip: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    this.setCookie(res, await this.auth.enrollFinish(body, ip));
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'strict' as const,
      path: '/v1/admin',
    };
  }

  private setCookie(res: Response, login: AdminLogin): void {
    res.cookie(ADMIN_SESSION_COOKIE, login.token, {
      ...this.cookieOptions(),
      expires: login.expiresAt,
    });
  }
}
