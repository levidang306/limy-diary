// Web: the UMK is stored encrypted (AES-GCM) in IndexedDB under a NON-EXTRACTABLE WebCrypto key that
// also lives in IndexedDB. Script on this origin can still use the key (an XSS bug is game over on any
// web app — see ENCRYPTION.md §9), but the raw key bytes can't be read out or copied off the device.
// "Don't remember on this browser" keeps the UMK in memory only, so it's gone when the tab closes.

const DB = 'limy';
const STORE = 'keys';
const WRAP_KEY = 'device-wrap-key';
const entryFor = (userId: string) => `umk:${userId}`;

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await db();
  return new Promise<T>((resolve, reject) => {
    const req = fn(database.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).finally(() => database.close());
}

async function wrapKey(): Promise<CryptoKey> {
  const existing = await tx<CryptoKey | undefined>('readonly', (s) => s.get(WRAP_KEY));
  if (existing) return existing;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  await tx('readwrite', (s) => s.put(key, WRAP_KEY));
  return key;
}

/** Session-only keys for users who chose "don't remember on this browser". */
const memory = new Map<string, Uint8Array>();

export const keyStore = {
  supportsForgetOnClose: true,

  async load(userId: string, _decode?: (b64: string) => Uint8Array): Promise<Uint8Array | null> {
    const inMemory = memory.get(userId);
    if (inMemory) return inMemory;
    try {
      const entry = await tx<{ iv: Uint8Array<ArrayBuffer>; ct: ArrayBuffer } | undefined>(
        'readonly',
        (s) => s.get(entryFor(userId)),
      );
      if (!entry) return null;
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: entry.iv },
        await wrapKey(),
        entry.ct,
      );
      return new Uint8Array(plain);
    } catch {
      return null; // storage blocked/cleared or key mismatch: just ask for the passphrase again
    }
  },

  async save(
    userId: string,
    umk: Uint8Array,
    _encode?: (b: Uint8Array) => string,
    opts: { remember?: boolean } = {},
  ): Promise<void> {
    if (opts.remember === false) {
      memory.set(userId, umk);
      await tx('readwrite', (s) => s.delete(entryFor(userId))).catch(() => undefined);
      return;
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      await wrapKey(),
      new Uint8Array(umk),
    );
    await tx('readwrite', (s) => s.put({ iv, ct }, entryFor(userId)));
  },

  async clear(userId: string): Promise<void> {
    memory.get(userId)?.fill(0);
    memory.delete(userId);
    await tx('readwrite', (s) => s.delete(entryFor(userId))).catch(() => undefined);
  },

  async clearAll(): Promise<void> {
    for (const k of memory.values()) k.fill(0);
    memory.clear();
    // Deleting the store also destroys the device wrap key.
    await tx('readwrite', (s) => s.clear()).catch(() => undefined);
  },
};
