// Web: localStorage, namespaced. Callers store only ciphertext (drafts sealed with the UMK).
const NS = 'limy:';
const safe = (key: string) => key.replace(/[^A-Za-z0-9_.-]/g, '_');

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null; // blocked (private mode / disabled storage)
  }
}

export const localStore = {
  async get(key: string): Promise<string | null> {
    return storage()?.getItem(NS + safe(key)) ?? null;
  },
  async set(key: string, value: string): Promise<void> {
    try {
      storage()?.setItem(NS + safe(key), value);
    } catch {
      // quota exceeded: the server copy is the fallback
    }
  },
  async remove(key: string): Promise<void> {
    storage()?.removeItem(NS + safe(key));
  },
  async keys(prefix: string): Promise<string[]> {
    const s = storage();
    if (!s) return [];
    const p = NS + safe(prefix);
    const out: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k?.startsWith(p)) out.push(k.slice(NS.length));
    }
    return out;
  },
  async clear(prefix = ''): Promise<void> {
    for (const k of await this.keys(prefix)) await this.remove(k);
  },
};
