import crypto from 'node:crypto';

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const CALLBACK_PATH = '/auth/callback';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;

/**
 * Anchor pending OAuth states on globalThis so state lookups stay consistent
 * across reloads or module boundaries, bounded to prevent memory exhaustion.
 */
const pendingStates = (globalThis.__limyOAuthPendingStates ??= new Map());

export const OAUTH_PROVIDERS = {
  google: {
    id: 'google',
    authProviderKey: 'GOOGLE',
    name: 'Google',
    clientIdEnv: 'GOOGLE_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_CLIENT_SECRET',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile',
    usePkce: true,
    extraAuthorizeParams: { prompt: 'select_account' },
  },
  facebook: {
    id: 'facebook',
    authProviderKey: 'FACEBOOK',
    name: 'Facebook',
    clientIdEnv: 'FACEBOOK_CLIENT_ID',
    clientSecretEnv: 'FACEBOOK_CLIENT_SECRET',
    authorizeUrl: 'https://www.facebook.com/v21.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v21.0/oauth/access_token',
    scope: 'public_profile,email',
    usePkce: false,
    extraAuthorizeParams: {},
  },
  github: {
    id: 'github',
    authProviderKey: 'GITHUB',
    name: 'GitHub',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email',
    usePkce: false,
    extraAuthorizeParams: {},
  },
};

export function getAppUrl(env = process.env) {
  const raw = env['APP_URL'] || 'http://localhost:3000';
  return String(raw).trim().replace(/\/+$/, '');
}

export function getExpectedOrigin(env = process.env) {
  return new URL(getAppUrl(env)).origin;
}

export function getRedirectUri(callbackPath = CALLBACK_PATH, env = process.env) {
  return `${getAppUrl(env)}${callbackPath}`;
}

/**
 * Validates the Origin header on SameSite=None cookie-authenticated mutations.
 * Strictly requires exact match with APP_URL origin, plus direct local loopback
 * when testing locally on http://localhost:3000 without a forwarded proxy host.
 */
export function isAllowedRequestOrigin(req, env = process.env) {
  const originHeader = req.headers?.origin;
  if (!originHeader || typeof originHeader !== 'string') return false;
  const expected = getExpectedOrigin(env);
  if (originHeader === expected) return true;
  const forwardedHost = req.headers?.['x-forwarded-host'];
  const host = String(req.headers?.host || '').trim();
  if (!forwardedHost && (host === 'localhost:3000' || host === '127.0.0.1:3000')) {
    return originHeader === `http://${host}`;
  }
  return false;
}

export function getProviderConfig(providerId) {
  if (typeof providerId !== 'string') return null;
  return OAUTH_PROVIDERS[providerId.toLowerCase()] ?? null;
}

export function getProviderCredentials(providerId, env = process.env) {
  const cfg = getProviderConfig(providerId);
  if (!cfg) return null;
  const clientId = String(env[cfg.clientIdEnv] || '').trim();
  const clientSecret = String(env[cfg.clientSecretEnv] || '').trim();
  const missingSecrets = [];
  if (!clientId) missingSecrets.push(cfg.clientIdEnv);
  if (!clientSecret) missingSecrets.push(cfg.clientSecretEnv);
  return {
    cfg,
    clientId,
    clientSecret,
    configured: missingSecrets.length === 0,
    missingSecrets,
  };
}

export function listProviderStatuses(env = process.env) {
  return Object.values(OAUTH_PROVIDERS).map((cfg) => {
    const creds = getProviderCredentials(cfg.id, env);
    return {
      id: cfg.id,
      name: cfg.name,
      configured: Boolean(creds?.configured),
    };
  });
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createPkceChallenge(codeVerifier) {
  return crypto.createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
}

export function createOAuthState(providerId, locale = 'en') {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  pendingStates.set(state, {
    provider: providerId,
    locale: locale === 'vi' ? 'vi' : 'en',
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce, codeVerifier };
}

export function consumeOAuthState(incomingState, cookieNonce) {
  if (!incomingState || !cookieNonce || typeof incomingState !== 'string' || typeof cookieNonce !== 'string') {
    return null;
  }
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return null;
  }
  return entry;
}

export function buildAuthorizeUrl(providerId, { state, codeVerifier, env = process.env }) {
  const creds = getProviderCredentials(providerId, env);
  if (!creds || !creds.configured) return null;
  const { cfg, clientId } = creds;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(CALLBACK_PATH, env),
    response_type: 'code',
    scope: cfg.scope,
    state,
    ...cfg.extraAuthorizeParams,
  });
  if (cfg.usePkce && codeVerifier) {
    params.set('code_challenge', createPkceChallenge(codeVerifier));
    params.set('code_challenge_method', 'S256');
  }
  return `${cfg.authorizeUrl}?${params.toString()}`;
}

/**
 * Unpartitioned SameSite=None; Secure; HttpOnly cookie so top-level OAuth popups
 * and the AI Studio cross-origin preview iframe share the exact same cookie jar.
 */
export function buildStateCookie(nonce, clear = false) {
  if (clear) {
    return `${STATE_COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Path=${CALLBACK_PATH}; Max-Age=0`;
  }
  return `${STATE_COOKIE_NAME}=${encodeURIComponent(nonce)}; HttpOnly; Secure; SameSite=None; Path=${CALLBACK_PATH}; Max-Age=600`;
}

/**
 * Exchanges an authorization code server-side using CLIENT_SECRET and retrieves
 * the normalized user profile from the provider's official API.
 */
export async function exchangeCodeAndFetchProfile(
  providerId,
  code,
  codeVerifier,
  { env = process.env, fetchImpl = fetch } = {},
) {
  const creds = getProviderCredentials(providerId, env);
  if (!creds || !creds.configured) {
    throw new Error(`${providerId} OAuth credentials are not configured`);
  }
  const { cfg, clientId, clientSecret } = creds;
  const redirectUri = getRedirectUri(CALLBACK_PATH, env);

  const tokenParams = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId,
    client_secret: clientSecret,
    code,
    redirect_uri: redirectUri,
  });
  if (cfg.usePkce && codeVerifier) {
    tokenParams.set('code_verifier', codeVerifier);
  }

  const tokenResp = await fetchImpl(cfg.tokenUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: tokenParams,
  });

  let tokenData;
  try {
    tokenData = await tokenResp.json();
  } catch {
    throw new Error(`Invalid token response from ${cfg.name}`);
  }
  if (!tokenResp.ok || !tokenData?.access_token) {
    throw new Error(tokenData?.error_description || tokenData?.error || `${cfg.name} token exchange failed`);
  }

  const accessToken = tokenData.access_token;

  if (cfg.id === 'google') {
    const profileResp = await fetchImpl('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    });
    const profile = await profileResp.json();
    if (!profileResp.ok || !profile?.sub || !profile?.email) {
      throw new Error('Could not read Google account profile');
    }
    return {
      provider: 'google',
      authProviderKey: 'GOOGLE',
      providerUserId: String(profile.sub),
      email: String(profile.email).trim().toLowerCase(),
      emailVerified: profile.email_verified === true,
      displayName: String(profile.name || profile.given_name || profile.email.split('@')[0]).trim().slice(0, 50),
    };
  }

  if (cfg.id === 'facebook') {
    const profileUrl = new URL('https://graph.facebook.com/v21.0/me');
    profileUrl.searchParams.set('fields', 'id,name,email');
    const profileResp = await fetchImpl(profileUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    });
    const profile = await profileResp.json();
    if (!profileResp.ok || !profile?.id) {
      throw new Error('Could not read Facebook account profile');
    }
    const email = profile.email
      ? String(profile.email).trim().toLowerCase()
      : `fb-${profile.id}@users.limy.app`;
    return {
      provider: 'facebook',
      authProviderKey: 'FACEBOOK',
      providerUserId: String(profile.id),
      email,
      emailVerified: Boolean(profile.email),
      displayName: String(profile.name || 'Facebook User').trim().slice(0, 50),
    };
  }

  if (cfg.id === 'github') {
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Limy-Couple-Diary',
    };
    const userResp = await fetchImpl('https://api.github.com/user', { headers });
    const profile = await userResp.json();
    if (!userResp.ok || !profile?.id) {
      throw new Error('Could not read GitHub account profile');
    }
    let email = profile.email ? String(profile.email).trim().toLowerCase() : '';
    let emailVerified = false;
    try {
      const emailsResp = await fetchImpl('https://api.github.com/user/emails', { headers });
      if (emailsResp.ok) {
        const emails = await emailsResp.json();
        if (Array.isArray(emails)) {
          const primary =
            emails.find((e) => e.primary && e.verified) ||
            emails.find((e) => e.verified) ||
            emails.find((e) => e.primary);
          if (primary?.email) {
            email = String(primary.email).trim().toLowerCase();
            emailVerified = Boolean(primary.verified);
          }
        }
      }
    } catch {
      // Fallback to public email or noreply address
    }
    if (!email) {
      email = `${profile.id}+${profile.login || 'github'}@users.noreply.github.com`.toLowerCase();
    }
    return {
      provider: 'github',
      authProviderKey: 'GITHUB',
      providerUserId: String(profile.id),
      email,
      emailVerified,
      displayName: String(profile.name || profile.login || 'GitHub User').trim().slice(0, 50),
    };
  }

  throw new Error(`Unsupported provider: ${providerId}`);
}

export function renderOAuthCallbackHtml(success, { provider, errorMessage } = {}) {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider: provider || null }
    : { type: 'OAUTH_AUTH_ERROR', provider: provider || null, error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  const statusText = success
    ? 'Signed in to Limy. This window will close automatically.'
    : 'Sign-in could not be completed. You can close this window and try again.';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Limy Sign-in</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #FFF8F1; color: #3A2A28; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
      .box { max-width: 360px; background: #FFFCF9; border: 1px solid #EBDCD4; border-radius: 16px; padding: 24px; }
      h1 { font-size: 18px; margin: 0 0 8px; color: #C8566E; }
      p { font-size: 14px; line-height: 1.5; margin: 0; color: #6E5855; }
    </style>
  </head>
  <body>
    <div class="box">
      <h1>Limy</h1>
      <p>${statusText}</p>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}
