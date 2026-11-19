import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { ENV, type Env } from '../config/env.js';

/** Publicly known development key — production config validation requires a real one. */
const DEV_KEY = Buffer.alloc(32, 7);
const VERSION = 1;

/**
 * Server-side secrets for the admin realm: seals TOTP secrets at rest (AES-256-GCM) and keys the
 * audit log's IP hashes. Nothing here can decrypt user content — that never reaches the server.
 */
@Injectable()
export class SecretBox {
  private readonly sealKey: Buffer;
  private readonly ipKey: Buffer;

  constructor(@Inject(ENV) env: Env) {
    const master = env.ADMIN_TOTP_ENC_KEY ? Buffer.from(env.ADMIN_TOTP_ENC_KEY, 'base64') : DEV_KEY;
    if (!env.ADMIN_TOTP_ENC_KEY && env.NODE_ENV === 'development') {
      new Logger(SecretBox.name).warn('ADMIN_TOTP_ENC_KEY not set — using the development key');
    }
    const derive = (info: string) =>
      Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), info, 32));
    this.sealKey = derive('limy/admin/totp-seal/v1');
    this.ipKey = derive('limy/admin/audit-ip/v1');
  }

  seal(plaintext: string, context: string): Uint8Array<ArrayBuffer> {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.sealKey, iv);
    cipher.setAAD(Buffer.from(context));
    const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return new Uint8Array(Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), ct]));
  }

  open(sealed: Uint8Array, context: string): string {
    const buf = Buffer.from(sealed);
    if (buf[0] !== VERSION) throw new Error('unknown sealed secret version');
    const decipher = createDecipheriv('aes-256-gcm', this.sealKey, buf.subarray(1, 13));
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(buf.subarray(13, 29));
    return Buffer.concat([decipher.update(buf.subarray(29)), decipher.final()]).toString('utf8');
  }

  /** Keyed hash of an IP address: lets admins correlate events without storing addresses. */
  ipHash(ip: string | undefined): string | null {
    if (!ip) return null;
    return createHmac('sha256', this.ipKey).update(ip).digest('hex').slice(0, 32);
  }
}
