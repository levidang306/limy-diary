import { randomUUID } from 'node:crypto';

import { NotificationsService } from '../src/notifications/notifications.service.js';
import {
  createTestApp,
  PASSWORD,
  pairCouple,
  resetDb,
  uniqueEmail,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
  await resetDb(ctx.prisma);
});
afterAll(async () => {
  await ctx.app.close();
});

describe('languages', () => {
  it('keeps the sign-up language and writes emails in it', async () => {
    const email = uniqueEmail('vi');
    const res = await ctx
      .http()
      .post('/v1/auth/signup')
      .send({
        email,
        password: PASSWORD,
        displayName: 'Linh',
        device: { platform: 'WEB' },
        locale: 'vi',
      })
      .expect(201);
    expect(res.body.user.locale).toBe('vi');
    const mail = ctx.outbox.sent.find((m) => m.to === email)!;
    expect(mail.subject).toBe('Xác nhận email của bạn cho Limy');
    expect(mail.html).toContain('<html lang="vi">');
    expect(mail.text).toContain('Chào Linh,');

    const en = uniqueEmail('en');
    await ctx
      .http()
      .post('/v1/auth/signup')
      .send({ email: en, password: PASSWORD, displayName: 'Minh', device: { platform: 'WEB' } })
      .expect(201);
    expect(ctx.outbox.sent.find((m) => m.to === en)!.subject).toBe('Confirm your email for Limy');
    await ctx
      .http()
      .post('/v1/auth/signup')
      .send({
        email: uniqueEmail(),
        password: PASSWORD,
        displayName: 'X',
        device: { platform: 'WEB' },
        locale: 'fr',
      })
      .expect(422);
  });

  it('sends notifications in the recipient’s language', async () => {
    const { a, b } = await pairCouple(ctx);
    await ctx.prisma.user.update({ where: { id: b.userId }, data: { locale: 'vi' } });
    await ctx.prisma.pushDevice.create({
      data: { userId: b.userId, token: `ExponentPushToken[${randomUUID()}]`, platform: 'IOS' },
    });
    const name = (await ctx.prisma.user.findUniqueOrThrow({ where: { id: a.userId } })).displayName;
    await ctx.app.get(NotificationsService).sharedMemory(a.userId, randomUUID());
    expect(ctx.push.sent.at(-1)?.body).toBe(`${name} vừa chia sẻ một kỷ niệm mới 💌`);
  });
});
