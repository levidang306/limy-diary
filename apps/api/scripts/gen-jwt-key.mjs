// Prints a fresh Ed25519 signing key as a single-line env var for JWT_PRIVATE_KEY.
// Usage: pnpm --filter @limy/api keys:jwt   (store the output as a secret; never commit it)
import { generateKeyPairSync } from 'node:crypto';

const pem = generateKeyPairSync('ed25519')
  .privateKey.export({ type: 'pkcs8', format: 'pem' })
  .toString()
  .trim();
console.log(`JWT_PRIVATE_KEY="${pem.replace(/\n/g, '\\n')}"`);
