import type { Device } from '@limy/contracts';
import * as ExpoDevice from 'expo-device';
import { Platform } from 'react-native';

/** Describes this device for the "Signed-in devices" list. */
export function currentDevice(): Device {
  const platform = Platform.OS === 'ios' ? 'IOS' : Platform.OS === 'android' ? 'ANDROID' : 'WEB';
  const name =
    Platform.OS === 'web'
      ? browserName()
      : (ExpoDevice.modelName ?? ExpoDevice.deviceName ?? undefined);
  return { platform, ...(name ? { name: name.slice(0, 100) } : {}) };
}

function browserName(): string | undefined {
  if (typeof navigator === 'undefined') return undefined;
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Safari\//.test(ua)
        ? 'Safari'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : 'Browser';
  const os = /Mac OS X/.test(ua)
    ? 'macOS'
    : /Windows/.test(ua)
      ? 'Windows'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return os ? `${browser} on ${os}` : browser;
}
