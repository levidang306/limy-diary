// iOS / Android: small key→value files in the app's private documents directory. Callers store only
// ciphertext here (e.g. drafts sealed with the UMK) — never plaintext diary content.
import { Directory, File, Paths } from 'expo-file-system';

const dir = () => new Directory(Paths.document, 'limy-local');
const safe = (key: string) => key.replace(/[^A-Za-z0-9_.-]/g, '_');

function ensureDir(): Directory {
  const d = dir();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

export const localStore = {
  async get(key: string): Promise<string | null> {
    const f = new File(ensureDir(), safe(key));
    return f.exists ? f.textSync() : null;
  },
  async set(key: string, value: string): Promise<void> {
    const f = new File(ensureDir(), safe(key));
    f.write(value);
  },
  async remove(key: string): Promise<void> {
    const f = new File(ensureDir(), safe(key));
    if (f.exists) f.delete();
  },
  async keys(prefix: string): Promise<string[]> {
    const p = safe(prefix);
    return ensureDir()
      .list()
      .filter((x): x is File => x instanceof File)
      .map((f) => f.name)
      .filter((n) => n.startsWith(p));
  },
  /** Remove everything under a prefix (sign-out / diary reset). */
  async clear(prefix = ''): Promise<void> {
    for (const name of await this.keys(prefix)) new File(ensureDir(), name).delete();
  },
};
