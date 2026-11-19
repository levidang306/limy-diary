import 'reflect-metadata';

import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { adminCreateRequestSchema } from '@limy/contracts';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { LoginLimiter } from '../auth/login-limiter.js';
import { EnvModule } from '../config/env.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminAccountsService } from './admin-accounts.service.js';
import { AdminAuthService } from './admin-auth.service.js';
import { AdminSessions } from './admin-sessions.service.js';
import { AuditService } from './audit.service.js';
import { SecretBox } from './secret-box.js';

@Module({
  imports: [EnvModule, PrismaModule],
  providers: [
    SecretBox,
    AuditService,
    AdminSessions,
    AdminAuthService,
    AdminAccountsService,
    LoginLimiter,
  ],
})
class AdminCliModule {}

const USAGE = `Create an admin and print a one-time enrolment link (password + authenticator app):

  pnpm --filter @limy/api admin:create --email you@limy.app --name "Your Name" [--role SUPER_ADMIN|SUPPORT|ANALYST]

The first admin must be created this way; after that, super admins invite others from the dashboard.`;

async function main(): Promise<void> {
  const file = new URL('../../.env', import.meta.url);
  if (process.env.NODE_ENV !== 'production' && existsSync(file)) process.loadEnvFile(file);

  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      name: { type: 'string' },
      role: { type: 'string', default: 'SUPER_ADMIN' },
      help: { type: 'boolean' },
    },
  });
  const input = adminCreateRequestSchema.safeParse({
    email: values.email,
    displayName: values.name,
    role: values.role,
  });
  if (values.help || !input.success) {
    console.log(USAGE);
    if (!values.help)
      console.error(
        `\n${input.error?.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n')}`,
      );
    process.exitCode = values.help ? 0 : 1;
    return;
  }

  const ctx = await NestFactory.createApplicationContext(AdminCliModule, {
    logger: ['error', 'warn'],
  });
  try {
    const link = await ctx.get(AdminAccountsService).create(null, input.data);
    console.log(`\nCreated ${link.admin.role} ${link.admin.email}.`);
    console.log(
      `Open this link within 72 hours to set a password and an authenticator app:\n\n  ${link.enrollUrl}\n`,
    );
    console.log('Treat it like a password: anyone with the link can claim the account.');
  } finally {
    await ctx.close();
  }
}

await main();
