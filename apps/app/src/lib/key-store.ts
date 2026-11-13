// iOS / Android: the unlocked User Master Key lives in the Keychain / Android Keystore-backed storage,
// readable only by this app on this device, never backed up (ENCRYPTION.md §6.1).
import * as SecureStore from 'expo-secure-store';

const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const keyFor = (userId: string) => `limy.umk.${userId}`;
const INDEX = 'limy.umk.index';

async function remember(userId: string): Promise<void> {
  const ids = new Set(
    JSON.parse((await SecureStore.getItemAsync(INDEX, OPTIONS)) ?? '[]') as string[],
  );
  ids.add(userId);
  await SecureStore.setItemAsync(INDEX, JSON.stringify([...ids]), OPTIONS);
}

export const keyStore = {
  /** Native always persists (the OS keystore is the protection). */
  supportsForgetOnClose: false,

  async load(userId: string, decode: (b64: string) => Uint8Array): Promise<Uint8Array | null> {
    const value = await SecureStore.getItemAsync(keyFor(userId), OPTIONS);
    return value ? decode(value) : null;
  },

  async save(
    userId: string,
    umk: Uint8Array,
    encode: (b: Uint8Array) => string,
    _opts: { remember?: boolean } = {},
  ): Promise<void> {
    await SecureStore.setItemAsync(keyFor(userId), encode(umk), OPTIONS);
    await remember(userId);
  },

  async clear(userId: string): Promise<void> {
    await SecureStore.deleteItemAsync(keyFor(userId), OPTIONS);
  },

  /** Wipe every stored UMK on this device (sign-out). */
  async clearAll(): Promise<void> {
    const ids = JSON.parse((await SecureStore.getItemAsync(INDEX, OPTIONS)) ?? '[]') as string[];
    await Promise.all(ids.map((id) => SecureStore.deleteItemAsync(keyFor(id), OPTIONS)));
    await SecureStore.deleteItemAsync(INDEX, OPTIONS);
  },
};
