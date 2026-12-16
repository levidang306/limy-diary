import {
  DEFAULT_WIDGET_PREFERENCES,
  WIDGET_APP_GROUP_ID,
  WIDGET_SNAPSHOT_KEY,
  widgetPreferencesSchema,
  widgetSnapshotSchema,
  type WidgetPreferences,
  type WidgetSnapshot,
} from '@limy/contracts';
import { NativeModules, Platform } from 'react-native';

import { localStore } from '@/lib/local-store';

interface NativeWidgetBridgeModule {
  setSnapshot?: (appGroupId: string, key: string, jsonPayload: string) => Promise<void>;
  clearSnapshot?: (appGroupId: string, key: string) => Promise<void>;
  reloadAllTimelines?: () => Promise<void>;
}

const nativeBridge = (NativeModules as { LimyWidgetBridge?: NativeWidgetBridgeModule })
  .LimyWidgetBridge;

const prefsKey = (userId: string) => `widgets.prefs.${userId}`;
const snapshotStoreKey = (userId: string) => `widgets.snapshot.${userId}`;

export async function loadWidgetPreferences(userId: string): Promise<WidgetPreferences> {
  const raw = await localStore.get(prefsKey(userId));
  if (!raw) return DEFAULT_WIDGET_PREFERENCES;
  try {
    return widgetPreferencesSchema.parse(JSON.parse(raw));
  } catch {
    return DEFAULT_WIDGET_PREFERENCES;
  }
}

export async function saveWidgetPreferences(
  userId: string,
  prefs: WidgetPreferences,
): Promise<WidgetPreferences> {
  const valid = widgetPreferencesSchema.parse(prefs);
  await localStore.set(prefsKey(userId), JSON.stringify(valid));
  return valid;
}

/**
 * Syncs the decrypted, privacy-checked WidgetSnapshot into OS-protected shared storage
 * (iOS App Group `group.app.limy` / Android SharedPreferences) and triggers native timeline refresh.
 * On web or when running in Expo Go without custom native modules, persists locally for Widget Studio.
 */
export async function syncWidgetSnapshot(userId: string, snapshot: WidgetSnapshot): Promise<void> {
  const valid = widgetSnapshotSchema.parse(snapshot);
  const serialized = JSON.stringify(valid);
  await localStore.set(snapshotStoreKey(userId), serialized);

  if (Platform.OS !== 'web' && nativeBridge?.setSnapshot) {
    try {
      await nativeBridge.setSnapshot(WIDGET_APP_GROUP_ID, WIDGET_SNAPSHOT_KEY, serialized);
      await nativeBridge.reloadAllTimelines?.();
    } catch {
      // Never block app interaction if the OS widget daemon throttles reload
    }
  }
}

/** Immediately zeroes out stored widget snapshots on diary lock or sign-out. */
export async function purgeWidgetSnapshot(userId: string | null): Promise<void> {
  if (userId) {
    await localStore.remove(snapshotStoreKey(userId));
  }
  if (Platform.OS !== 'web' && nativeBridge?.clearSnapshot) {
    try {
      await nativeBridge.clearSnapshot(WIDGET_APP_GROUP_ID, WIDGET_SNAPSHOT_KEY);
      await nativeBridge.reloadAllTimelines?.();
    } catch {
      // ignore native cleanup errors
    }
  }
}
