import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CALLBACK_PATH,
  buildAuthorizeUrl,
  buildStateCookie,
  consumeOAuthState,
  createOAuthState,
  createPkceChallenge,
  getRedirectUri,
  isAllowedRequestOrigin,
  listProviderStatuses,
  renderOAuthCallbackHtml,
} from './oauth.mjs';

test('getRedirectUri derives callback strictly from APP_URL with trailing slash stripped', () => {
  assert.equal(
    getRedirectUri(CALLBACK_PATH, { APP_URL: 'https://ais-dev-example.run.app/' }),
    'https://ais-dev-example.run.app/auth/callback',
  );
  assert.equal(
    getRedirectUri(CALLBACK_PATH, { APP_URL: 'https://ais-pre-example.run.app' }),
    'https://ais-pre-example.run.app/auth/callback',
  );
});

test('createOAuthState + consumeOAuthState enforces single-use and browser-bound nonce', () => {
  const { state, nonce, codeVerifier } = createOAuthState('google', 'vi');
  assert.ok(state.length === 64);
  assert.ok(nonce.length === 64);
  assert.ok(codeVerifier.length >= 32);

  // Wrong nonce must fail and consume state (single-use prevents brute force)
  const { state: s2 } = createOAuthState('facebook', 'en');
  assert.equal(consumeOAuthState(s2, 'wrong-nonce'), null);

  // Valid state + nonce succeeds once
  const entry = consumeOAuthState(state, nonce);
  assert.ok(entry);
  assert.equal(entry.provider, 'google');
  assert.equal(entry.locale, 'vi');

  // Replay must fail
  assert.equal(consumeOAuthState(state, nonce), null);
});

test('buildAuthorizeUrl includes APP_URL redirect_uri and PKCE for Google', () => {
  const env = {
    APP_URL: 'https://ais-dev-demo.run.app',
    GOOGLE_CLIENT_ID: 'gid-123',
    GOOGLE_CLIENT_SECRET: 'gsec-456',
    FACEBOOK_CLIENT_ID: 'fb-123',
    FACEBOOK_CLIENT_SECRET: 'fbsec-456',
  };
  const { state, codeVerifier } = createOAuthState('google');
  const gUrl = new URL(buildAuthorizeUrl('google', { state, codeVerifier, env }));
  assert.equal(gUrl.origin, 'https://accounts.google.com');
  assert.equal(gUrl.searchParams.get('client_id'), 'gid-123');
  assert.equal(gUrl.searchParams.get('redirect_uri'), 'https://ais-dev-demo.run.app/auth/callback');
  assert.equal(gUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(gUrl.searchParams.get('code_challenge'), createPkceChallenge(codeVerifier));

  const fbUrl = new URL(buildAuthorizeUrl('facebook', { state: 'st-fb', env }));
  assert.equal(fbUrl.origin, 'https://www.facebook.com');
  assert.equal(fbUrl.searchParams.get('client_id'), 'fb-123');
  assert.equal(fbUrl.searchParams.get('redirect_uri'), 'https://ais-dev-demo.run.app/auth/callback');
  assert.equal(fbUrl.searchParams.get('scope'), 'public_profile,email');
});

test('listProviderStatuses accurately flags configured vs unconfigured providers', () => {
  const statuses = listProviderStatuses({
    GOOGLE_CLIENT_ID: 'g-id',
    GOOGLE_CLIENT_SECRET: 'g-sec',
    FACEBOOK_CLIENT_ID: 'fb-id',
    FACEBOOK_CLIENT_SECRET: '',
    GITHUB_CLIENT_ID: '',
    GITHUB_CLIENT_SECRET: '',
  });
  assert.deepEqual(statuses, [
    { id: 'google', name: 'Google', configured: true },
    { id: 'facebook', name: 'Facebook', configured: false },
    { id: 'github', name: 'GitHub', configured: false },
  ]);
});

test('buildStateCookie emits unpartitioned HttpOnly Secure SameSite=None cookie', () => {
  const cookie = buildStateCookie('nonce-abc');
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=None/);
  assert.match(cookie, /Path=\/auth\/callback/);
  assert.doesNotMatch(cookie, /Partitioned/);
});

test('isAllowedRequestOrigin blocks cross-origin and missing Origin headers', () => {
  const env = { APP_URL: 'https://ais-dev-demo.run.app' };
  assert.equal(
    isAllowedRequestOrigin({ headers: { origin: 'https://ais-dev-demo.run.app' } }, env),
    true,
  );
  assert.equal(
    isAllowedRequestOrigin({ headers: { origin: 'https://evil.run.app' } }, env),
    false,
  );
  assert.equal(isAllowedRequestOrigin({ headers: {} }, env), false);
  // Direct localhost dev check (no x-forwarded-host)
  assert.equal(
    isAllowedRequestOrigin(
      { headers: { origin: 'http://localhost:3000', host: 'localhost:3000' } },
      env,
    ),
    true,
  );
  // Spoofed localhost when behind reverse proxy must be rejected
  assert.equal(
    isAllowedRequestOrigin(
      {
        headers: {
          origin: 'http://localhost:3000',
          host: 'localhost:3000',
          'x-forwarded-host': 'ais-dev-demo.run.app',
        },
      },
      env,
    ),
    false,
  );
});

test('renderOAuthCallbackHtml escapes script tags and posts strictly to window.location.origin', () => {
  const html = renderOAuthCallbackHtml(false, {
    provider: 'google',
    errorMessage: '</script><script>alert(1)</script>',
  });
  assert.doesNotMatch(html, /<\/script><script>alert/);
  assert.match(html, /window\.opener\.postMessage\(msg, window\.location\.origin\)/);
});
