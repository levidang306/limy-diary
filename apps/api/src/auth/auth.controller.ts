import {
  CLIENT_HEADER,
  REFRESH_COOKIE,
  changePasswordRequestSchema,
  forgotPasswordRequestSchema,
  googleLoginRequestSchema,
  loginRequestSchema,
  refreshRequestSchema,
  resetPasswordRequestSchema,
  signupRequestSchema,
  tokenRequestSchema,
  type AuthResponse,
  type Device,
  type SessionListResponse,
} from '@limy/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';

import { ENV, type Env } from '../config/env.js';
import { Errors } from '../common/errors.js';
import { type Actor, CurrentActor, Public } from './actor.js';
import { type AuthResult, AuthService } from './auth.service.js';
import { SessionService } from './session.service.js';

const MINUTE = 60_000;

type Signup = z.output<typeof signupRequestSchema>;
type Login = z.output<typeof loginRequestSchema>;
type GoogleLogin = z.output<typeof googleLoginRequestSchema>;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 10 * MINUTE } })
  @Post('signup')
  async signup(
    @Body({ schema: signupRequestSchema }) body: Signup,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.respond(res, body.device, await this.auth.signup(body));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body({ schema: loginRequestSchema }) body: Login,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.respond(res, body.device, await this.auth.login(body));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @Post('google')
  @HttpCode(HttpStatus.OK)
  async google(
    @Body({ schema: googleLoginRequestSchema }) body: GoogleLogin,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.respond(res, body.device, await this.auth.loginWithGoogle(body));
  }

  /** Native: token in body. Web: HttpOnly cookie + required client header (CSRF defence). */
  @Public()
  @Throttle({ default: { limit: 30, ttl: MINUTE } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Body({ schema: refreshRequestSchema }) body: z.output<typeof refreshRequestSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const fromCookie = !body.refreshToken;
    const token = body.refreshToken ?? this.cookieToken(req);
    if (!token) throw Errors.invalidRefresh();
    try {
      const result = await this.auth.refresh(token);
      if (fromCookie) {
        this.setCookie(res, result.refreshToken);
        return result.body;
      }
      return { ...result.body, refreshToken: result.refreshToken };
    } catch (err) {
      if (fromCookie) this.clearCookie(res);
      throw err;
    }
  }

  /** Works without a valid access token so a client with only a refresh token can still sign out. */
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Body({ schema: refreshRequestSchema }) body: z.output<typeof refreshRequestSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const token = body.refreshToken ?? this.cookieToken(req);
    if (token) await this.sessions.revokeByRefreshToken(token);
    this.clearCookie(res);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  async verifyEmail(@Body({ schema: tokenRequestSchema }) body: { token: string }): Promise<void> {
    await this.auth.verifyEmail(body.token);
  }

  @Throttle({ default: { limit: 3, ttl: 60 * MINUTE } })
  @Post('resend-verification')
  @HttpCode(HttpStatus.ACCEPTED)
  async resendVerification(@CurrentActor() actor: Actor): Promise<void> {
    await this.auth.resendVerification(actor.userId);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 15 * MINUTE } })
  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  async forgot(
    @Body({ schema: forgotPasswordRequestSchema }) body: { email: string },
  ): Promise<void> {
    await this.auth.forgotPassword(body.email);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * MINUTE } })
  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  async reset(
    @Body({ schema: resetPasswordRequestSchema }) body: { token: string; newPassword: string },
  ): Promise<void> {
    await this.auth.resetPassword(body.token, body.newPassword);
  }

  @Throttle({ default: { limit: 5, ttl: 15 * MINUTE } })
  @Post('password/change')
  @HttpCode(HttpStatus.NO_CONTENT)
  async change(
    @CurrentActor() actor: Actor,
    @Body({ schema: changePasswordRequestSchema })
    body: { currentPassword: string; newPassword: string },
  ): Promise<void> {
    await this.auth.changePassword(
      actor.userId,
      actor.sessionId,
      body.currentPassword,
      body.newPassword,
    );
  }

  @Get('sessions')
  async listSessions(@CurrentActor() actor: Actor): Promise<SessionListResponse> {
    const rows = await this.sessions.listActive(actor.userId);
    return {
      items: rows.map((s) => ({
        id: s.id,
        platform: s.platform,
        deviceName: s.deviceName,
        createdAt: s.createdAt.toISOString(),
        lastUsedAt: s.lastUsedAt.toISOString(),
        current: s.id === actor.sessionId,
      })),
    };
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeSession(
    @CurrentActor() actor: Actor,
    @Param('id', { schema: z.uuid() }) id: string,
  ): Promise<void> {
    const mine = (await this.sessions.listActive(actor.userId)).some((s) => s.id === id);
    if (!mine) throw Errors.notFound('Session'); // 404, not 403: don't confirm other users' session ids
    await this.sessions.revoke(id, 'REVOKED_BY_USER');
  }

  // ---- helpers ----------------------------------------------------------------

  private respond(res: Response, device: Device, result: AuthResult): AuthResponse {
    if (device.platform === 'WEB') {
      this.setCookie(res, result.refreshToken);
      return result.body;
    }
    return { ...result.body, refreshToken: result.refreshToken };
  }

  private cookieToken(req: Request): string | null {
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    const token = cookies?.[REFRESH_COOKIE];
    if (!token) return null;
    // Cookie-authenticated calls must come from our web app: a custom header forces a CORS preflight,
    // which only allow-listed origins pass.
    if (!req.headers[CLIENT_HEADER.toLowerCase()]) throw Errors.missingClientHeader();
    return token;
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'strict' as const,
      path: '/v1/auth',
    };
  }

  private setCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE, token, {
      ...this.cookieOptions(),
      maxAge: this.env.SESSION_IDLE_DAYS * 86_400_000,
    });
  }

  private clearCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }
}
