import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const serverSrc = readFileSync(resolve(process.cwd(), 'server.mjs'), 'utf8');
const canonicalErrorsSrc = readFileSync(
  resolve(process.cwd(), 'apps/api/src/common/errors.ts'),
  'utf8',
);

test('server.mjs uses canonical NO_COUPLE error code (never NOT_IN_COUPLE)', () => {
  assert.ok(serverSrc.includes("'NO_COUPLE'"), 'server.mjs must throw NO_COUPLE');
  assert.equal(
    serverSrc.includes("'NOT_IN_COUPLE'"),
    false,
    'legacy NOT_IN_COUPLE must be removed',
  );
  assert.ok(canonicalErrorsSrc.includes("'NO_COUPLE'"));
});

test('server.mjs aligns auth, key proof, and invite error codes with apps/api/src/common/errors.ts', () => {
  const requiredCanonicalCodes = [
    'UNAUTHENTICATED',
    'INVALID_REFRESH_TOKEN',
    'INVALID_KEY_PROOF',
    'NO_COUPLE',
    'ALREADY_IN_COUPLE',
    'COUPLE_FULL',
    'INVITE_NOT_FOUND',
    'INVITE_EXPIRED',
    'INVALID_INVITE_CODE',
    'OWN_INVITE',
    'INVITE_CODE_TAKEN',
  ];

  for (const code of requiredCanonicalCodes) {
    assert.ok(
      canonicalErrorsSrc.includes(`'${code}'`),
      `Canonical NestJS errors.ts should define ${code}`,
    );
    assert.ok(serverSrc.includes(`'${code}'`), `server.mjs must emit canonical error code ${code}`);
  }

  const forbiddenLegacyCodes = ['NOT_IN_COUPLE', 'BAD_VERIFIER', 'INVALID_INVITE', 'SPACE_FULL'];
  for (const bad of forbiddenLegacyCodes) {
    assert.equal(
      serverSrc.includes(`'${bad}'`),
      false,
      `server.mjs should not contain drifted error code ${bad}`,
    );
  }
});
