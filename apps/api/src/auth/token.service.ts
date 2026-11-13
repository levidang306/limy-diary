import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
} from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';

import { ENV, type Env } from '../config/env.js';

export const ACCESS_AUDIENCE = 'limy-app';
const ISSUER = 'limy-api';

export interface AccessClaims {
  userId: string;
  sessionId: string;
}

/** Short-lived EdDSA access tokens. Refresh tokens are opaque and live in the sessions table. */
@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);
  private readonly privateKey: KeyObject;
  private readonly publicKey: KeyObject;
  private readonly kid: string;
  readonly ttlSeconds: number;

  constructor(@Inject(ENV) env: Env) {
    this.ttlSeconds = env.ACCESS_TOKEN_TTL_SECONDS;
    this.kid = env.JWT_KEY_ID;
    if (env.JWT_PRIVATE_KEY) {
      this.privateKey = createPrivateKey(env.JWT_PRIVATE_KEY.replace(/\\n/g, '\n'));
    } else {
      // Development/test only (production config validation requires a key). Access tokens die on
      // restart, which is harmless: clients refresh with their DB-backed refresh token.
      this.privateKey = generateKeyPairSync('ed25519').privateKey;
      if (env.NODE_ENV === 'development') {
        this.logger.warn('JWT_PRIVATE_KEY not set — using an ephemeral signing key');
      }
    }
    if (this.privateKey.asymmetricKeyType !== 'ed25519') {
      throw new Error('JWT_PRIVATE_KEY must be an Ed25519 key');
    }
    this.publicKey = createPublicKey(this.privateKey);
  }

  async issue(claims: AccessClaims): Promise<string> {
    return new SignJWT({ sid: claims.sessionId })
      .setProtectedHeader({ alg: 'EdDSA', kid: this.kid, typ: 'at+jwt' })
      .setSubject(claims.userId)
      .setIssuer(ISSUER)
      .setAudience(ACCESS_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.ttlSeconds}s`)
      .sign(this.privateKey);
  }

  /** Returns claims for a valid token, or null for anything invalid/expired/foreign. */
  async verify(token: string): Promise<AccessClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.publicKey, {
        issuer: ISSUER,
        audience: ACCESS_AUDIENCE,
        algorithms: ['EdDSA'],
        typ: 'at+jwt',
      });
      if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') return null;
      return { userId: payload.sub, sessionId: payload.sid };
    } catch {
      return null;
    }
  }
}
