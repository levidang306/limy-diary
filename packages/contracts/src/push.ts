/** Push notification devices (Expo push service). Notifications never contain diary content. */
import { z } from 'zod';

export const registerPushDeviceRequestSchema = z.strictObject({
  /** e.g. ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx] */
  token: z
    .string()
    .regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/, 'invalid push token')
    .max(200),
  platform: z.enum(['IOS', 'ANDROID']),
});
export type RegisterPushDeviceRequest = z.infer<typeof registerPushDeviceRequestSchema>;
