import { Inject, Injectable } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';

import { ENV, type Env } from '../config/env.js';

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

/** Verifies Google ID tokens (signature, issuer, expiry, audience). Replaced by a fake in tests. */
@Injectable()
export class GoogleVerifier {
  private readonly client = new OAuth2Client();
  readonly audiences: string[];

  constructor(@Inject(ENV) env: Env) {
    this.audiences = env.GOOGLE_CLIENT_IDS;
  }

  get enabled(): boolean {
    return this.audiences.length > 0;
  }

  async verify(idToken: string): Promise<GoogleIdentity | null> {
    try {
      const ticket = await this.client.verifyIdToken({ idToken, audience: this.audiences });
      const p = ticket.getPayload();
      if (!p?.sub || !p.email) return null;
      return {
        sub: p.sub,
        email: p.email.toLowerCase(),
        emailVerified: p.email_verified === true,
        name: p.name ?? null,
      };
    } catch {
      return null;
    }
  }
}
