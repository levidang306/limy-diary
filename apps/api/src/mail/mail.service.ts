import { Inject, Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

import { ENV, type Env } from '../config/env.js';

export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Anything that can deliver an email. Tests swap in an in-memory outbox. */
export interface MailTransport {
  send(mail: OutgoingMail & { from: string }): Promise<void>;
}

export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT');

export class SmtpTransport implements MailTransport {
  private readonly transporter: Transporter;

  constructor(env: Env) {
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
    });
  }

  async send(mail: OutgoingMail & { from: string }): Promise<void> {
    await this.transporter.sendMail(mail);
  }
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * Send without failing the caller: a mail outage must not break signup or reveal account existence.
   * Recipients are not logged (PII); failures are.
   */
  async send(mail: OutgoingMail): Promise<void> {
    try {
      await this.transport.send({ ...mail, from: this.env.EMAIL_FROM });
    } catch (err) {
      this.logger.error({ err, subject: mail.subject }, 'Email delivery failed');
    }
  }
}
