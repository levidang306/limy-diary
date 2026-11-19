import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { translate } from '@/i18n/runtime';
import { api } from '@/lib/api';
import { localStore } from '@/lib/local-store';

/**
 * Push notifications (native only). Pushes never carry diary content — only "Linh shared a new
 * memory 💌" and the entry id, which the app opens and decrypts itself (docs/SECURITY.md).
 */
const TOKEN_KEY = 'push.token';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function register(token: string) {
  await api.request('PUT', '/v1/me/push-devices', {
    body: { token, platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' },
  });
  await localStore.set(TOKEN_KEY, token);
}

/** Ask once (after unlocking), then keep this device's token registered. Failures are silent. */
async function setUp(): Promise<void> {
  if (!Device.isDevice) return; // simulators can't receive remote pushes
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: translate('common.nav.memories'),
      // Re-exported from NotificationChannelManager.types (a runtime enum the import plugin can't follow).
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return;
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
  const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : {});
  await register(data);
}

function openFrom(response: Notifications.NotificationResponse | null | undefined) {
  if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  const entryId = response.notification.request.content.data?.entryId;
  if (typeof entryId === 'string' && /^[0-9a-f-]{36}$/i.test(entryId)) {
    router.push(`/diary/entry/${entryId}`);
  }
}

/** Mount once inside the unlocked app. */
export function usePushNotifications(): void {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    setUp().catch((e) => __DEV__ && console.warn('Push setup skipped', e));
    const tokenSub = Notifications.addPushTokenListener(() => {
      setUp().catch(() => undefined);
    });
    const tapSub = Notifications.addNotificationResponseReceivedListener(openFrom);
    return () => {
      tokenSub.remove();
      tapSub.remove();
    };
  }, []);
  // The tap that launched the app (cold start).
  useEffect(() => {
    if (last) {
      openFrom(last);
      Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    }
  }, [last]);
}

/** On sign-out: stop pushes to this device (needs the session, so call before logging out). */
export async function unregisterPush(): Promise<void> {
  const token = await localStore.get(TOKEN_KEY);
  if (!token) return;
  try {
    await api.request('DELETE', `/v1/me/push-devices/${encodeURIComponent(token)}`);
  } finally {
    await localStore.remove(TOKEN_KEY);
  }
}
