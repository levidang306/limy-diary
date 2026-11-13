import { Global, Module } from '@nestjs/common';

import { ENV, type Env } from '../config/env.js';
import { MAIL_TRANSPORT, MailService, SmtpTransport } from './mail.service.js';

@Global()
@Module({
  providers: [
    { provide: MAIL_TRANSPORT, inject: [ENV], useFactory: (env: Env) => new SmtpTransport(env) },
    MailService,
  ],
  exports: [MailService],
})
export class MailModule {}
