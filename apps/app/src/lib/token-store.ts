// iOS / Android: the refresh token lives in Keychain / Keystore-backed storage, this device only.
import * as SecureStore from 'expo-secure-store';

const KEY = 'limy.refreshToken';
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const tokenStore = {
  /** Native clients hold the refresh token themselves. */
  holdsRefreshToken: true,
  get: () => SecureStore.getItemAsync(KEY, OPTIONS),
  set: (token: string) => SecureStore.setItemAsync(KEY, token, OPTIONS),
  clear: () => SecureStore.deleteItemAsync(KEY, OPTIONS),
};
