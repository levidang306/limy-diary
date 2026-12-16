import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CALLBACK_PATH,
  STATE_COOKIE_NAME,
  buildAuthorizeUrl,
  buildStateCookie,
  consumeOAuthState,
  createOAuthState,
  exchangeCodeAndFetchProfile,
  getProviderConfig,
  getProviderCredentials,
  isAllowedRequestOrigin,
  listProviderStatuses,
  renderOAuthCallbackHtml,
} from './server/oauth.mjs';
import {
  FREE_LIMITS,
  VND_PRICES,
  buildVietQrPayload,
  computeSubscriptionExpiry,
  generateOrderCode,
  getProviderConfigStatus,
  getWebhookSecret,
  signHmacSha256,
  signVNPay,
  verifyHmacSha256,
  verifyVNPaySignature,
} from './server/billing.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(root, 'apps', 'app', 'dist');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const TOKEN_SECRET = crypto.randomBytes(32);
const REFRESH_COOKIE = 'limy_rt';
const ACCESS_TTL_S = 900;
const QUOTA_BYTES = 5 * 1024 * 1024 * 1024;
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 25 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.map': 'application/json',
};

// ---- In-memory zero-knowledge store (stores only opaque ciphertext & metadata) ----

const state = {
  users: new Map(), // id -> UserRecord
  usersByEmail: new Map(), // email -> userId
  oauthLinks: new Map(), // `${provider}:${providerUserId}` -> userId
  sessions: new Map(), // sessionId -> { id, userId, refreshToken, platform, deviceName, createdAt, lastUsedAt }
  keys: new Map(), // userId -> KeysRecord
  media: new Map(), // mediaId -> MediaRecord
  blobs: new Map(), // storageKey -> Buffer
  entries: new Map(), // entryId -> EntryRecord
  comments: new Map(), // commentId -> CommentRecord
  perspectives: new Map(), // `${entryId}:${authorId}` -> PerspectiveRecord
  couples: new Map(), // spaceId -> CoupleRecord
  invites: new Map(), // lookupId -> InviteRecord
  dailyAnswers: new Map(), // `${spaceId}:${promptDate}:${authorId}` -> AnswerRecord
  pulses: new Map(), // `${spaceId}:${userId}` -> PulseRecord
  loveNotes: new Map(), // noteId -> LoveNoteRecord
  milestones: new Map(), // milestoneId -> MilestoneRecord
  bucketItems: new Map(), // bucketId -> BucketRecord
  capsules: new Map(), // capsuleId -> CapsuleRecord
  places: new Map(), // placeId -> CouplePlaceRecord
  datePlans: new Map(), // planId -> DatePlanRecord
  partnerNotes: new Map(), // noteId -> PartnerNoteRecord
  subscriptions: new Map(), // userId -> SubscriptionRecord
  paymentOrders: new Map(), // orderCode -> PaymentOrderRecord
  billingWebhookEvents: new Set(), // `${provider}:${providerTxId}` for idempotency
  pushDevices: new Map(), // `${userId}:${token}` -> device
  reports: [],
};

// ---- Crypto / Token Helpers ----

const nowIso = () => new Date().toISOString();
const todayIso = () => new Date().toISOString().slice(0, 10);
const uuid = () => crypto.randomUUID();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || '').split(':');
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const pair of raw.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    out[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
  }
  return out;
}

function requestOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`)
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

// ---- HTTP Helpers ----

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    throw httpErr(400, 'BAD_JSON', 'Invalid JSON body');
  }
}

function httpErr(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendNoContent(res, extraHeaders = {}) {
  res.writeHead(204, { 'Cache-Control': 'no-store', ...extraHeaders });
  res.end();
}

function setRefreshCookie(token, clear = false) {
  // Unpartitioned HttpOnly; Secure; SameSite=None so the OAuth callback popup and
  // the AI Studio cross-origin preview iframe share the same cookie jar.
  if (clear) {
    return `${REFRESH_COOKIE}=; HttpOnly; Secure; SameSite=None; Path=/v1/auth; Max-Age=0`;
  }
  return `${REFRESH_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Path=/v1/auth; Max-Age=2592000`;
}

function sendHtml(res, status, html, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(html);
}

// ---- Domain Serializers ----

function serializeUser(u) {
  const providers = u.authProviders ? [...u.authProviders] : u.passwordHash ? ['PASSWORD'] : [];
  return {
    id: u.id,
    email: u.email,
    emailVerified: u.emailVerified !== false,
    displayName: u.displayName,
    locale: u.locale,
    timezone: u.timezone,
    hasPassword: !!u.passwordHash,
    authProviders: providers,
    keysInitialized: state.keys.has(u.id),
    createdAt: u.createdAt,
  };
}

function userCouple(userId) {
  for (const space of state.couples.values()) {
    if (space.members.some((m) => m.userId === userId)) return space;
  }
  return null;
}

function serializeAvatar(u, viewerId, origin) {
  if (!u.avatarMediaId) return null;
  const media = state.media.get(u.avatarMediaId);
  if (!media) return null;
  const isSelf = u.id === viewerId;
  const wrappedKey = isSelf ? u.avatarKeyPersonal : u.avatarKeyShared;
  if (!wrappedKey) return null;
  return {
    mediaId: media.id,
    url: `${origin}/_storage/${encodeURIComponent(media.storageKey)}`,
    thumbUrl: `${origin}/_storage/${encodeURIComponent(media.thumbKey || media.storageKey)}`,
    wrappedKey,
    wrapKeyVersion: isSelf ? 1 : u.avatarCskVersion || 1,
    keyScope: isSelf ? 'PERSONAL' : 'SHARED',
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  };
}

function serializeMedia(m, origin) {
  return {
    id: m.id,
    kind: m.kind,
    byteSize: m.byteSize,
    thumbSize: m.thumbSize,
    durationMs: m.durationMs ?? null,
    url: `${origin}/_storage/${encodeURIComponent(m.storageKey)}`,
    thumbUrl: `${origin}/_storage/${encodeURIComponent(m.thumbKey || m.storageKey)}`,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  };
}

function serializeEntry(e, origin) {
  const media = (e.mediaIds || [])
    .map((id) => state.media.get(id))
    .filter(Boolean)
    .map((m) => serializeMedia(m, origin));
  const comments = [...state.comments.values()].filter((c) => c.entryId === e.id);
  const perspectives = [...state.perspectives.values()]
    .filter((p) => p.entryId === e.id)
    .map((p) => ({
      id: p.id,
      entryId: p.entryId,
      authorId: p.authorId,
      ciphertext: p.ciphertext,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }));
  return {
    id: e.id,
    authorId: e.authorId,
    scope: e.scope,
    coupleSpaceId: e.coupleSpaceId ?? null,
    status: e.status,
    occurredOn: e.occurredOn,
    ciphertext: e.ciphertext,
    wrappedDek: e.wrappedDek,
    wrapKeyVersion: e.wrapKeyVersion,
    revision: e.revision,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
    deletedAt: e.deletedAt ?? null,
    media,
    reactions: e.reactions || [],
    commentCount: comments.length,
    perspectives,
  };
}

function serializeCouple(space, userId, origin) {
  const me = space.members.find((m) => m.userId === userId);
  const invite =
    [...state.invites.values()].find(
      (i) => i.spaceId === space.id && new Date(i.expiresAt).getTime() > Date.now(),
    ) || null;
  return {
    space: {
      id: space.id,
      cskVersion: space.cskVersion,
      profileCipher: space.profileCipher ?? null,
      needsKeyRotation: !!space.needsKeyRotation,
      createdAt: space.createdAt,
    },
    me: {
      role: me.role,
      joinedAt: me.joinedAt,
      cskVersion: me.cskVersion,
      wrappedCsk: me.wrappedCsk ?? null,
      sealedCsk: me.sealedCsk ?? null,
    },
    members: space.members.map((m) => {
      const u = state.users.get(m.userId);
      const k = state.keys.get(m.userId);
      return {
        userId: m.userId,
        displayName: u?.displayName || 'Partner',
        role: m.role,
        joinedAt: m.joinedAt,
        publicKey: k?.publicKey ?? null,
        keyStatus: m.wrappedCsk ? 'OK' : m.sealedCsk ? 'RESHARED' : 'NEEDS_RESHARE',
        avatar: u ? serializeAvatar(u, userId, origin) : null,
      };
    }),
    invite: invite ? { lookupId: invite.lookupId, expiresAt: invite.expiresAt } : null,
  };
}

function serializeCapsule(cap, todayStr = todayIso()) {
  const isUnlocked = cap.unlockOn <= todayStr;
  return {
    id: cap.id,
    authorId: cap.authorId,
    scope: cap.scope,
    coupleSpaceId: cap.coupleSpaceId ?? null,
    unlockOn: cap.unlockOn,
    isUnlocked,
    openedAt: cap.openedAt ?? null,
    hintCipher: cap.hintCipher ?? null,
    ciphertext: isUnlocked ? cap.ciphertext : null,
    wrappedDek: isUnlocked ? cap.wrappedDek : null,
    wrapKeyVersion: cap.wrapKeyVersion,
    createdAt: cap.createdAt,
  };
}

function canReadEntry(entry, userId) {
  if (entry.authorId === userId) return true;
  if (entry.scope !== 'SHARED' || entry.status !== 'PUBLISHED' || entry.deletedAt) return false;
  const space = userCouple(userId);
  return !!space && space.id === entry.coupleSpaceId;
}

function createWebSession(user, deviceName = 'Web browser') {
  const sessionId = uuid();
  const refreshToken = crypto.randomBytes(32).toString('base64url');
  const now = nowIso();
  state.sessions.set(sessionId, {
    id: sessionId,
    userId: user.id,
    refreshToken,
    platform: 'WEB',
    deviceName,
    createdAt: now,
    lastUsedAt: now,
  });
  return { sessionId, refreshToken };
}

function findOrCreateSsoUser(profile, locale = 'en') {
  const linkKey = `${profile.provider}:${profile.providerUserId}`;
  let userId = state.oauthLinks.get(linkKey);
  let user = userId ? state.users.get(userId) : null;

  if (!user && profile.emailVerified && profile.email) {
    const byEmailId = state.usersByEmail.get(profile.email);
    if (byEmailId) user = state.users.get(byEmailId) || null;
  }

  if (!user) {
    const email = profile.email || `${profile.provider}-${profile.providerUserId}@users.limy.app`;
    user = {
      id: uuid(),
      email,
      emailVerified: Boolean(profile.emailVerified),
      passwordHash: null,
      authProviders: new Set([profile.authProviderKey]),
      displayName: profile.displayName || 'Limy Member',
      locale: locale === 'vi' ? 'vi' : 'en',
      timezone: 'UTC',
      createdAt: nowIso(),
      avatarMediaId: null,
      avatarKeyPersonal: null,
      avatarKeyShared: null,
      avatarCskVersion: null,
    };
    state.users.set(user.id, user);
    if (!state.usersByEmail.has(email)) state.usersByEmail.set(email, user.id);
  } else {
    if (!user.authProviders) user.authProviders = new Set(user.passwordHash ? ['PASSWORD'] : []);
    user.authProviders.add(profile.authProviderKey);
    if (profile.emailVerified) user.emailVerified = true;
  }

  state.oauthLinks.set(linkKey, user.id);
  return user;
}

function issueAuthSession(user, device, res) {
  const sessionId = uuid();
  const refreshToken = crypto.randomBytes(32).toString('base64url');
  const now = nowIso();
  state.sessions.set(sessionId, {
    id: sessionId,
    userId: user.id,
    refreshToken,
    platform: device?.platform || 'WEB',
    deviceName: device?.name || 'Web browser',
    createdAt: now,
    lastUsedAt: now,
  });
  const accessToken = signToken({
    sub: user.id,
    sid: sessionId,
    exp: Math.floor(Date.now() / 1000) + ACCESS_TTL_S,
  });
  const isWeb = (device?.platform || 'WEB') === 'WEB';
  return sendJson(
    res,
    200,
    {
      accessToken,
      expiresIn: ACCESS_TTL_S,
      ...(isWeb ? {} : { refreshToken }),
      user: serializeUser(user),
    },
    isWeb ? { 'Set-Cookie': setRefreshCookie(refreshToken) } : {},
  );
}

function requireAuth(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) throw httpErr(401, 'UNAUTHENTICATED', 'Please sign in again');
  const claims = verifyToken(auth.slice(7));
  if (!claims || !state.users.has(claims.sub)) {
    throw httpErr(401, 'UNAUTHENTICATED', 'Please sign in again');
  }
  return { user: state.users.get(claims.sub), sessionId: claims.sid };
}

function requireCouple(userId) {
  const space = userCouple(userId);
  if (!space) throw httpErr(404, 'NO_COUPLE', 'You are not in a couple space yet');
  return space;
}

const TIER_RANK = { FREE: 0, PLUS: 1, ULTRA: 2 };
const MB = 1024 * 1024;
const GB = 1024 * MB;

function planLimitsFor(tier) {
  if (tier === 'ULTRA') {
    return {
      maxPlaces: null,
      maxMonthlyPlans: null,
      maxDailySpins: null,
      maxPartnerNotes: null,
      maxPhotosPerEntry: null,
      storageQuotaBytes: 100 * GB,
      allCuratedSpots: true,
      allHandbookGuides: true,
      dateTemplates: true,
      allWidgets: true,
      premiumBookExport: true,
    };
  }
  if (tier === 'PLUS') {
    return {
      maxPlaces: null,
      maxMonthlyPlans: null,
      maxDailySpins: null,
      maxPartnerNotes: null,
      maxPhotosPerEntry: 10,
      storageQuotaBytes: 10 * GB,
      allCuratedSpots: true,
      allHandbookGuides: true,
      dateTemplates: false,
      allWidgets: true,
      premiumBookExport: false,
    };
  }
  return {
    maxPlaces: FREE_LIMITS.places,
    maxMonthlyPlans: FREE_LIMITS.monthlyPlans,
    maxDailySpins: 3,
    maxPartnerNotes: FREE_LIMITS.partnerNotes,
    maxPhotosPerEntry: 3,
    storageQuotaBytes: 500 * MB,
    allCuratedSpots: false,
    allHandbookGuides: false,
    dateTemplates: false,
    allWidgets: false,
    premiumBookExport: false,
  };
}

function getActiveSubForUser(userId) {
  const sub = state.subscriptions.get(userId);
  if (!sub) return null;
  if (sub.status === 'EXPIRED') return null;
  if (new Date(sub.expiresAt).getTime() <= Date.now()) {
    sub.status = 'EXPIRED';
    return null;
  }
  return sub;
}

function datingScopeId(userId) {
  const space = userCouple(userId);
  return space ? space.id : userId;
}

function getBillingUsage(userId) {
  const scopeId = datingScopeId(userId);
  const currentMonth = todayIso().slice(0, 7);
  let placesCount = 0;
  for (const pl of state.places.values()) {
    if (pl.coupleSpaceId === scopeId || pl.createdById === userId) placesCount += 1;
  }
  let monthlyPlansCount = 0;
  for (const dp of state.datePlans.values()) {
    if (
      (dp.coupleSpaceId === scopeId || dp.createdById === userId) &&
      String(dp.createdAt || '').slice(0, 7) === currentMonth
    ) {
      monthlyPlansCount += 1;
    }
  }
  let partnerNotesCount = 0;
  for (const pn of state.partnerNotes.values()) {
    if (pn.coupleSpaceId === scopeId || pn.authorId === userId) partnerNotesCount += 1;
  }
  return { placesCount, monthlyPlansCount, partnerNotesCount };
}

function resolveSubscriptionSnapshot(userId) {
  const mySub = getActiveSubForUser(userId);
  const space = userCouple(userId);
  const partnerMember = space ? space.members.find((m) => m.userId !== userId) : null;
  const partnerSub = partnerMember ? getActiveSubForUser(partnerMember.userId) : null;

  const myTier = mySub?.tier || 'FREE';
  const partnerTier = partnerSub?.tier || 'FREE';
  const partnerWins = TIER_RANK[partnerTier] > TIER_RANK[myTier];
  const effectiveTier = partnerWins ? partnerTier : myTier;
  const activeSub = partnerWins ? partnerSub : mySub;
  const partnerUser = partnerWins && partnerMember ? state.users.get(partnerMember.userId) : null;

  const recentOrders = [...state.paymentOrders.values()]
    .filter((o) => o.userId === userId || (space && o.coupleSpaceId === space.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 10);

  return {
    effectiveTier,
    myTier,
    partnerTier,
    unlockedByPartnerName: partnerWins ? partnerUser?.displayName || 'Partner' : null,
    cycle: activeSub?.cycle ?? null,
    status: activeSub?.status ?? 'ACTIVE',
    provider: activeSub?.provider ?? null,
    startsAt: activeSub?.startsAt ?? null,
    expiresAt: activeSub?.expiresAt ?? null,
    limits: planLimitsFor(effectiveTier),
    usage: getBillingUsage(userId),
    recentOrders,
  };
}

function activateOrderFromWebhook({ provider, providerTxId, orderCode, amountVnd }) {
  const idempKey = `${provider}:${providerTxId}`;
  const order = state.paymentOrders.get(orderCode);
  if (!order) throw httpErr(404, 'ORDER_NOT_FOUND', 'Payment order not found');
  if (state.billingWebhookEvents.has(idempKey) || order.status === 'PAID') {
    return { alreadyProcessed: true, order };
  }
  if (Number(amountVnd) !== Number(order.amountVnd)) {
    throw httpErr(400, 'AMOUNT_MISMATCH', 'Webhook amount does not match order amount');
  }
  state.billingWebhookEvents.add(idempKey);
  const paidAt = nowIso();
  order.status = 'PAID';
  order.paidAt = paidAt;

  const existing = getActiveSubForUser(order.userId);
  const baseDate =
    existing && existing.tier === order.tier && new Date(existing.expiresAt).getTime() > Date.now()
      ? new Date(existing.expiresAt)
      : new Date();
  const expiresAt = computeSubscriptionExpiry(baseDate, order.cycle).toISOString();
  const space = userCouple(order.userId);
  state.subscriptions.set(order.userId, {
    id: existing?.id || uuid(),
    ownerUserId: order.userId,
    coupleSpaceId: space?.id ?? null,
    tier: order.tier,
    cycle: order.cycle,
    status: 'ACTIVE',
    provider: order.provider,
    startsAt: existing?.startsAt || paidAt,
    expiresAt,
  });
  return { alreadyProcessed: false, order };
}

function buildDailyQuestionStatus(space, promptDate, userId, fallbackPromptId) {
  const my = state.dailyAnswers.get(`${space.id}:${promptDate}:${userId}`) || null;
  const partnerMember = space.members.find((m) => m.userId !== userId) || null;
  const partner = partnerMember
    ? state.dailyAnswers.get(`${space.id}:${promptDate}:${partnerMember.userId}`) || null
    : null;
  const bothAnswered = !!(my && partner);
  const promptId = my?.promptId || partner?.promptId || fallbackPromptId || 'q-daily-1';
  const fmt = (a) =>
    a
      ? {
          id: a.id,
          promptDate: a.promptDate,
          promptId: a.promptId,
          authorId: a.authorId,
          ciphertext: a.ciphertext,
          cskVersion: a.cskVersion,
          createdAt: a.createdAt,
          updatedAt: a.updatedAt,
        }
      : null;
  return {
    promptDate,
    promptId,
    myAnswer: fmt(my),
    partnerAnswered: !!partner,
    bothAnswered,
    partnerAnswer: bothAnswered ? fmt(partner) : null,
  };
}

// ---- API Router ----

async function handleApi(req, res, url) {
  const method = req.method || 'GET';
  const p = url.pathname;
  const origin = requestOrigin(req);

  // Health & public config
  if (method === 'GET' && (p === '/health' || p === '/v1/health')) {
    return sendJson(res, 200, { status: 'ok' });
  }
  if (method === 'GET' && p === '/v1/config') {
    return sendJson(res, 200, {
      signupsOpen: true,
      maintenanceMessage: null,
      features: { memoryFilms: true },
    });
  }

  // ---- Billing Public Catalog & Signed Payment Webhooks (VietQR / MoMo / VNPay) ----
  if (method === 'GET' && p === '/v1/billing/plans') {
    const providerCfg = getProviderConfigStatus();
    return sendJson(res, 200, {
      currency: 'VND',
      couplePass: true,
      providers: [providerCfg.VIETQR, providerCfg.MOMO, providerCfg.VNPAY],
      plans: [
        { tier: 'FREE', monthlyVnd: 0, yearlyVnd: 0, yearlyDiscountPct: 0, limits: planLimitsFor('FREE') },
        {
          tier: 'PLUS',
          monthlyVnd: VND_PRICES.PLUS.MONTHLY,
          yearlyVnd: VND_PRICES.PLUS.YEARLY,
          yearlyDiscountPct: 40,
          limits: planLimitsFor('PLUS'),
        },
        {
          tier: 'ULTRA',
          monthlyVnd: VND_PRICES.ULTRA.MONTHLY,
          yearlyVnd: VND_PRICES.ULTRA.YEARLY,
          yearlyDiscountPct: 41,
          limits: planLimitsFor('ULTRA'),
        },
      ],
    });
  }

  if (method === 'POST' && (p === '/v1/billing/webhooks/vietqr' || p === '/v1/billing/webhooks/momo')) {
    const provider = p.endsWith('/momo') ? 'MOMO' : 'VIETQR';
    const rawBuf = await readBody(req);
    const rawText = rawBuf.toString('utf8');
    const sig = String(req.headers['x-limy-signature'] || '');
    if (!verifyHmacSha256(rawText, sig, getWebhookSecret(provider))) {
      throw httpErr(401, 'INVALID_SIGNATURE', 'Webhook signature verification failed');
    }
    let payload;
    try {
      payload = JSON.parse(rawText);
    } catch {
      throw httpErr(400, 'BAD_JSON', 'Invalid webhook JSON');
    }
    const result = activateOrderFromWebhook({
      provider,
      providerTxId: String(payload.providerTxId || payload.transId || uuid()),
      orderCode: String(payload.orderCode || ''),
      amountVnd: Number(payload.amountVnd || payload.amount || 0),
    });
    return sendJson(res, 200, { ok: true, alreadyProcessed: result.alreadyProcessed });
  }

  if ((method === 'GET' || method === 'POST') && p === '/v1/billing/webhooks/vnpay') {
    const params =
      method === 'GET' ? Object.fromEntries(url.searchParams.entries()) : await readJson(req);
    if (!verifyVNPaySignature(params, getWebhookSecret('VNPAY'))) {
      throw httpErr(401, 'INVALID_SIGNATURE', 'VNPay HMAC-SHA512 verification failed');
    }
    if (String(params.vnp_ResponseCode) !== '00') {
      return sendJson(res, 200, { RspCode: '00', Message: 'Ignored non-success response' });
    }
    const result = activateOrderFromWebhook({
      provider: 'VNPAY',
      providerTxId: String(params.vnp_TransactionNo || uuid()),
      orderCode: String(params.vnp_TxnRef || ''),
      amountVnd: Math.round(Number(params.vnp_Amount || 0) / 100),
    });
    return sendJson(res, 200, {
      RspCode: '00',
      Message: result.alreadyProcessed ? 'Order already confirmed' : 'Confirm Success',
    });
  }

  // ---- Storage presigned PUT/GET ----
  if (p.startsWith('/_storage/')) {
    const key = decodeURIComponent(p.slice('/_storage/'.length));
    if (method === 'PUT') {
      const buf = await readBody(req);
      state.blobs.set(key, buf);
      return sendNoContent(res);
    }
    if (method === 'GET') {
      const buf = state.blobs.get(key);
      if (!buf) throw httpErr(404, 'NOT_FOUND', 'Blob not found');
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': buf.length,
        'Cache-Control': 'private, max-age=3600',
      });
      return res.end(buf);
    }
  }

  // ---- SSO (Google, Facebook, GitHub) ----
  if (method === 'GET' && p === '/v1/auth/sso/providers') {
    return sendJson(res, 200, {
      providers: listProviderStatuses(),
      callbackPath: CALLBACK_PATH,
    });
  }

  const ssoUrlMatch = p.match(/^\/v1\/auth\/sso\/([a-z]+)\/url$/);
  if (method === 'GET' && ssoUrlMatch) {
    const providerId = ssoUrlMatch[1];
    const cfg = getProviderConfig(providerId);
    if (!cfg) throw httpErr(404, 'NOT_FOUND', 'Unsupported sign-in provider');
    const creds = getProviderCredentials(providerId);
    if (!creds.configured) {
      return sendJson(res, 200, {
        provider: cfg.id,
        configured: false,
        missingSecrets: creds.missingSecrets,
        callbackPath: CALLBACK_PATH,
      });
    }
    const locale = url.searchParams.get('locale') === 'vi' ? 'vi' : 'en';
    const { state: oauthState, nonce, codeVerifier } = createOAuthState(cfg.id, locale);
    const authUrl = buildAuthorizeUrl(cfg.id, { state: oauthState, codeVerifier });
    return sendJson(
      res,
      200,
      {
        provider: cfg.id,
        configured: true,
        url: authUrl,
        callbackPath: CALLBACK_PATH,
      },
      { 'Set-Cookie': buildStateCookie(nonce) },
    );
  }

  // ---- Auth ----
  if (method === 'POST' && p === '/v1/auth/signup') {
    const body = await readJson(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const displayName = String(body.displayName || '').trim();
    if (!email || !email.includes('@')) throw httpErr(422, 'VALIDATION_FAILED', 'Invalid email');
    if (password.length < 8) throw httpErr(422, 'VALIDATION_FAILED', 'Password too short');
    if (!displayName) throw httpErr(422, 'VALIDATION_FAILED', 'Display name required');
    if (state.usersByEmail.has(email)) {
      throw httpErr(409, 'EMAIL_TAKEN', 'An account with this email already exists');
    }
    const user = {
      id: uuid(),
      email,
      emailVerified: true,
      passwordHash: hashPassword(password),
      authProviders: new Set(['PASSWORD']),
      displayName,
      locale: body.locale === 'vi' ? 'vi' : 'en',
      timezone: 'UTC',
      createdAt: nowIso(),
      avatarMediaId: null,
      avatarKeyPersonal: null,
      avatarKeyShared: null,
      avatarCskVersion: null,
    };
    state.users.set(user.id, user);
    state.usersByEmail.set(email, user.id);
    return issueAuthSession(user, body.device, res);
  }

  if (method === 'POST' && p === '/v1/auth/login') {
    const body = await readJson(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const uid = state.usersByEmail.get(email);
    const user = uid ? state.users.get(uid) : null;
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      throw httpErr(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    return issueAuthSession(user, body.device, res);
  }

  if (method === 'POST' && p === '/v1/auth/refresh') {
    const body = await readJson(req);
    const cookies = parseCookies(req);
    const fromCookie = !body.refreshToken;
    if (fromCookie && cookies[REFRESH_COOKIE] && !isAllowedRequestOrigin(req)) {
      throw httpErr(403, 'FORBIDDEN_ORIGIN', 'Forbidden origin');
    }
    const rt = body.refreshToken || cookies[REFRESH_COOKIE];
    if (!rt) throw httpErr(401, 'INVALID_REFRESH_TOKEN', 'Please sign in again');
    const session = [...state.sessions.values()].find((s) => s.refreshToken === rt);
    if (!session) throw httpErr(401, 'INVALID_REFRESH_TOKEN', 'Please sign in again');
    const user = state.users.get(session.userId);
    if (!user) throw httpErr(401, 'INVALID_REFRESH_TOKEN', 'Please sign in again');
    session.lastUsedAt = nowIso();
    const accessToken = signToken({
      sub: user.id,
      sid: session.id,
      exp: Math.floor(Date.now() / 1000) + ACCESS_TTL_S,
    });
    return sendJson(res, 200, {
      accessToken,
      expiresIn: ACCESS_TTL_S,
      ...(session.platform === 'WEB' ? {} : { refreshToken: session.refreshToken }),
      user: serializeUser(user),
    });
  }

  if (method === 'POST' && p === '/v1/auth/logout') {
    const body = await readJson(req);
    const cookies = parseCookies(req);
    const fromCookie = !body.refreshToken;
    if (fromCookie && cookies[REFRESH_COOKIE] && !isAllowedRequestOrigin(req)) {
      throw httpErr(403, 'FORBIDDEN_ORIGIN', 'Forbidden origin');
    }
    const rt = body.refreshToken || cookies[REFRESH_COOKIE];
    if (rt) {
      for (const [sid, s] of state.sessions.entries()) {
        if (s.refreshToken === rt) state.sessions.delete(sid);
      }
    }
    return sendNoContent(res, { 'Set-Cookie': setRefreshCookie('', true) });
  }

  if (method === 'POST' && (p === '/v1/auth/forgot-password' || p === '/v1/auth/reset-password')) {
    return sendNoContent(res);
  }

  // ---- Authenticated routes ----
  const { user, sessionId } = requireAuth(req);

  if (method === 'POST' && p === '/v1/auth/resend-verification') return sendNoContent(res);

  if (method === 'POST' && p === '/v1/auth/change-password') {
    const body = await readJson(req);
    if (!verifyPassword(body.currentPassword, user.passwordHash)) {
      throw httpErr(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
    }
    user.passwordHash = hashPassword(body.newPassword);
    return sendNoContent(res);
  }

  if (method === 'GET' && p === '/v1/auth/sessions') {
    const items = [...state.sessions.values()]
      .filter((s) => s.userId === user.id)
      .map((s) => ({
        id: s.id,
        platform: s.platform,
        deviceName: s.deviceName,
        createdAt: s.createdAt,
        lastUsedAt: s.lastUsedAt,
        current: s.id === sessionId,
      }));
    return sendJson(res, 200, { items });
  }

  const sessMatch = p.match(/^\/v1\/auth\/sessions\/([^/]+)$/);
  if (method === 'DELETE' && sessMatch) {
    const s = state.sessions.get(sessMatch[1]);
    if (s && s.userId === user.id) state.sessions.delete(s.id);
    return sendNoContent(res);
  }

  // ---- Me ----
  if (method === 'GET' && p === '/v1/me') {
    return sendJson(res, 200, serializeUser(user));
  }
  if (method === 'PATCH' && p === '/v1/me') {
    const body = await readJson(req);
    if (body.displayName) user.displayName = String(body.displayName).trim();
    if (body.locale) user.locale = body.locale;
    if (body.timezone) user.timezone = body.timezone;
    return sendJson(res, 200, serializeUser(user));
  }
  if (method === 'DELETE' && p === '/v1/me') {
    state.users.delete(user.id);
    state.usersByEmail.delete(user.email);
    state.keys.delete(user.id);
    return sendNoContent(res, { 'Set-Cookie': setRefreshCookie('', true) });
  }
  if (method === 'GET' && p === '/v1/me/storage') {
    let usedBytes = 0;
    for (const m of state.media.values()) {
      if (m.ownerId === user.id) usedBytes += (m.byteSize || 0) + (m.thumbSize || 0);
    }
    const sub = resolveSubscriptionSnapshot(user.id);
    return sendJson(res, 200, { usedBytes, quotaBytes: sub.limits.storageQuotaBytes });
  }
  if (method === 'GET' && p === '/v1/me/avatar') {
    return sendJson(res, 200, serializeAvatar(user, user.id, origin));
  }
  if (method === 'PUT' && p === '/v1/me/avatar') {
    const body = await readJson(req);
    const m = state.media.get(body.mediaId);
    if (!m || m.ownerId !== user.id) throw httpErr(400, 'INVALID_MEDIA', 'Avatar upload not found');
    user.avatarMediaId = m.id;
    user.avatarKeyPersonal = body.wrappedKeyPersonal;
    user.avatarKeyShared = body.wrappedKeyShared || null;
    user.avatarCskVersion = body.cskVersion || null;
    return sendJson(res, 200, serializeAvatar(user, user.id, origin));
  }
  if (method === 'DELETE' && p === '/v1/me/avatar') {
    user.avatarMediaId = null;
    user.avatarKeyPersonal = null;
    user.avatarKeyShared = null;
    user.avatarCskVersion = null;
    return sendNoContent(res);
  }
  if (p.startsWith('/v1/me/push-devices')) {
    return sendNoContent(res);
  }

  // ---- Keys ----
  if (method === 'GET' && p === '/v1/keys') {
    const k = state.keys.get(user.id);
    if (!k) throw httpErr(404, 'KEYS_NOT_SET', 'Diary lock not initialized');
    return sendJson(res, 200, {
      suite: k.suite,
      umkVersion: k.umkVersion,
      kdf: k.kdf,
      umkWrappedByPass: k.umkWrappedByPass,
      umkWrappedByRecovery: k.umkWrappedByRecovery,
      publicKey: k.publicKey,
      privateKeyWrapped: k.privateKeyWrapped,
      updatedAt: k.updatedAt,
    });
  }
  if (method === 'PUT' && p === '/v1/keys') {
    const body = await readJson(req);
    const rec = { ...body, updatedAt: nowIso() };
    state.keys.set(user.id, rec);
    return sendJson(res, 200, {
      suite: rec.suite,
      umkVersion: rec.umkVersion,
      kdf: rec.kdf,
      umkWrappedByPass: rec.umkWrappedByPass,
      umkWrappedByRecovery: rec.umkWrappedByRecovery,
      publicKey: rec.publicKey,
      privateKeyWrapped: rec.privateKeyWrapped,
      updatedAt: rec.updatedAt,
    });
  }
  if (method === 'PATCH' && p === '/v1/keys/passphrase') {
    const body = await readJson(req);
    const k = state.keys.get(user.id);
    if (!k) throw httpErr(404, 'KEYS_NOT_SET', 'Diary keys have not been set up');
    if (k.umkVerifier !== body.umkVerifier) {
      throw httpErr(403, 'INVALID_KEY_PROOF', 'Unlock your diary on this device first');
    }
    k.kdf = body.kdf;
    k.umkWrappedByPass = body.umkWrappedByPass;
    k.updatedAt = nowIso();
    return sendJson(res, 200, {
      suite: k.suite,
      umkVersion: k.umkVersion,
      kdf: k.kdf,
      umkWrappedByPass: k.umkWrappedByPass,
      umkWrappedByRecovery: k.umkWrappedByRecovery,
      publicKey: k.publicKey,
      privateKeyWrapped: k.privateKeyWrapped,
      updatedAt: k.updatedAt,
    });
  }
  if (method === 'PATCH' && p === '/v1/keys/recovery') {
    const body = await readJson(req);
    const k = state.keys.get(user.id);
    if (!k) throw httpErr(404, 'KEYS_NOT_SET', 'Diary keys have not been set up');
    if (k.umkVerifier !== body.umkVerifier) {
      throw httpErr(403, 'INVALID_KEY_PROOF', 'Unlock your diary on this device first');
    }
    k.umkWrappedByRecovery = body.umkWrappedByRecovery;
    k.updatedAt = nowIso();
    return sendJson(res, 200, {
      suite: k.suite,
      umkVersion: k.umkVersion,
      kdf: k.kdf,
      umkWrappedByPass: k.umkWrappedByPass,
      umkWrappedByRecovery: k.umkWrappedByRecovery,
      publicKey: k.publicKey,
      privateKeyWrapped: k.privateKeyWrapped,
      updatedAt: k.updatedAt,
    });
  }
  if (method === 'DELETE' && p === '/v1/keys') {
    state.keys.delete(user.id);
    for (const [eid, e] of state.entries.entries()) {
      if (e.authorId === user.id && e.scope === 'PERSONAL') state.entries.delete(eid);
    }
    return sendNoContent(res);
  }

  // ---- Media ----
  if (method === 'POST' && p === '/v1/media/uploads') {
    const body = await readJson(req);
    const items = [];
    const expiresAt = new Date(Date.now() + 900_000).toISOString();
    for (const item of body.items || []) {
      const kind = item.kind || 'PHOTO';
      const storageKey = `${kind.toLowerCase()}/${item.id}/main`;
      const thumbKey = item.thumbSize > 0 ? `${kind.toLowerCase()}/${item.id}/thumb` : storageKey;
      state.media.set(item.id, {
        id: item.id,
        ownerId: user.id,
        kind,
        byteSize: item.byteSize,
        thumbSize: item.thumbSize || 0,
        durationMs: item.durationMs ?? null,
        storageKey,
        thumbKey,
        status: 'PENDING',
        createdAt: nowIso(),
      });
      items.push({
        id: item.id,
        putUrl: `${origin}/_storage/${encodeURIComponent(storageKey)}`,
        thumbPutUrl: `${origin}/_storage/${encodeURIComponent(thumbKey)}`,
        expiresAt,
      });
    }
    return sendJson(res, 201, { items });
  }

  const mediaCompleteMatch = p.match(/^\/v1\/media\/([^/]+)\/complete$/);
  if (method === 'POST' && mediaCompleteMatch) {
    const m = state.media.get(mediaCompleteMatch[1]);
    if (!m || m.ownerId !== user.id) throw httpErr(404, 'NOT_FOUND', 'Media not found');
    m.status = 'READY';
    return sendJson(res, 200, { id: m.id, status: 'READY' });
  }

  // ---- Entries & Timeline ----
  if (method === 'GET' && p === '/v1/entries/on-this-day') {
    const dateStr = url.searchParams.get('date') || todayIso();
    const scope = url.searchParams.get('scope') || 'ALL';
    const mmdd = dateStr.slice(5, 10);
    const space = userCouple(user.id);
    const items = [...state.entries.values()]
      .filter((e) => {
        if (e.status !== 'PUBLISHED' || e.deletedAt) return false;
        if (e.occurredOn >= dateStr || e.occurredOn.slice(5, 10) !== mmdd) return false;
        if (scope === 'PERSONAL') return e.scope === 'PERSONAL' && e.authorId === user.id;
        if (scope === 'SHARED') return e.scope === 'SHARED' && space && e.coupleSpaceId === space.id;
        return canReadEntry(e, user.id);
      })
      .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
      .map((e) => serializeEntry(e, origin));
    return sendJson(res, 200, { items });
  }

  if (method === 'GET' && p === '/v1/entries/days') {
    const from = url.searchParams.get('from') || '0000-01-01';
    const to = url.searchParams.get('to') || '9999-12-31';
    const scope = url.searchParams.get('scope') || 'PERSONAL';
    const space = userCouple(user.id);
    const counts = new Map();
    for (const e of state.entries.values()) {
      if (e.status !== 'PUBLISHED' || e.deletedAt) continue;
      if (e.occurredOn < from || e.occurredOn > to) continue;
      const ok =
        scope === 'PERSONAL'
          ? e.scope === 'PERSONAL' && e.authorId === user.id
          : scope === 'SHARED'
            ? e.scope === 'SHARED' && space && e.coupleSpaceId === space.id
            : canReadEntry(e, user.id);
      if (ok) counts.set(e.occurredOn, (counts.get(e.occurredOn) || 0) + 1);
    }
    const days = [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));
    return sendJson(res, 200, { days });
  }

  if (method === 'GET' && p === '/v1/timeline/summary') {
    const scope = url.searchParams.get('scope') || 'ALL';
    const gran = url.searchParams.get('granularity') === 'year' ? 'year' : 'month';
    const len = gran === 'year' ? 4 : 7;
    const space = userCouple(user.id);
    const bucketMap = new Map();
    for (const e of state.entries.values()) {
      if (e.status !== 'PUBLISHED' || e.deletedAt) continue;
      const ok =
        scope === 'PERSONAL'
          ? e.scope === 'PERSONAL' && e.authorId === user.id
          : scope === 'SHARED'
            ? e.scope === 'SHARED' && space && e.coupleSpaceId === space.id
            : canReadEntry(e, user.id);
      if (!ok) continue;
      const period = e.occurredOn.slice(0, len);
      const b = bucketMap.get(period) || {
        period,
        entryCount: 0,
        photoCount: 0,
        firstDay: e.occurredOn,
        lastDay: e.occurredOn,
        covers: [],
      };
      b.entryCount += 1;
      const photos = (e.mediaIds || []).filter((mid) => state.media.get(mid)?.kind === 'PHOTO');
      b.photoCount += photos.length;
      if (e.occurredOn < b.firstDay) b.firstDay = e.occurredOn;
      if (e.occurredOn > b.lastDay) b.lastDay = e.occurredOn;
      if (photos.length > 0) b.covers.push(e);
      bucketMap.set(period, b);
    }
    const buckets = [...bucketMap.values()]
      .sort((a, b) => b.period.localeCompare(a.period))
      .map((b) => ({
        period: b.period,
        entryCount: b.entryCount,
        photoCount: b.photoCount,
        firstDay: b.firstDay,
        lastDay: b.lastDay,
        covers: b.covers
          .sort((a, c) => c.occurredOn.localeCompare(a.occurredOn))
          .slice(0, 4)
          .map((e) => serializeEntry(e, origin)),
      }));
    return sendJson(res, 200, { buckets });
  }

  if (method === 'GET' && p === '/v1/timeline/photos') {
    const scope = url.searchParams.get('scope') || 'ALL';
    const space = userCouple(user.id);
    const items = [];
    for (const e of state.entries.values()) {
      if (e.status !== 'PUBLISHED' || e.deletedAt) continue;
      const ok =
        scope === 'PERSONAL'
          ? e.scope === 'PERSONAL' && e.authorId === user.id
          : scope === 'SHARED'
            ? e.scope === 'SHARED' && space && e.coupleSpaceId === space.id
            : canReadEntry(e, user.id);
      if (!ok) continue;
      for (const mid of e.mediaIds || []) {
        const m = state.media.get(mid);
        if (m && m.kind === 'PHOTO') {
          items.push({
            media: serializeMedia(m, origin),
            entryId: e.id,
            authorId: e.authorId,
            scope: e.scope,
            occurredOn: e.occurredOn,
            wrappedDek: e.wrappedDek,
            wrapKeyVersion: e.wrapKeyVersion,
          });
        }
      }
    }
    items.sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));
    return sendJson(res, 200, { items, nextCursor: null });
  }

  if (method === 'GET' && p === '/v1/entries') {
    const scope = url.searchParams.get('scope') || 'PERSONAL';
    const status = url.searchParams.get('status') || 'PUBLISHED';
    const includeDeleted =
      url.searchParams.get('deleted') === 'true' || url.searchParams.get('includeDeleted') === 'true';
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 30)));
    const space = userCouple(user.id);
    const items = [...state.entries.values()]
      .filter((e) => {
        if (includeDeleted) {
          if (!e.deletedAt || e.authorId !== user.id) return false;
        } else {
          if (e.deletedAt) return false;
          if (status === 'DRAFT' && (e.status !== 'DRAFT' || e.authorId !== user.id)) return false;
          if (status === 'PUBLISHED' && e.status !== 'PUBLISHED') return false;
        }
        if (from && e.occurredOn < from) return false;
        if (to && e.occurredOn > to) return false;
        if (scope === 'PERSONAL') return e.scope === 'PERSONAL' && e.authorId === user.id;
        if (scope === 'SHARED') return e.scope === 'SHARED' && space && e.coupleSpaceId === space.id;
        return canReadEntry(e, user.id);
      })
      .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((e) => serializeEntry(e, origin));
    return sendJson(res, 200, { items, nextCursor: null });
  }

  if (method === 'POST' && p === '/v1/entries') {
    const body = await readJson(req);
    const scope = body.scope || 'PERSONAL';
    const space = scope === 'SHARED' ? requireCouple(user.id) : null;
    const now = nowIso();
    const entry = {
      id: body.id || uuid(),
      authorId: user.id,
      scope,
      coupleSpaceId: space?.id ?? null,
      status: body.status || 'PUBLISHED',
      occurredOn: body.occurredOn,
      ciphertext: body.ciphertext,
      wrappedDek: body.wrappedDek,
      wrapKeyVersion: body.wrapKeyVersion || 1,
      revision: 1,
      mediaIds: body.mediaIds || [],
      reactions: [],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    state.entries.set(entry.id, entry);
    return sendJson(res, 201, serializeEntry(entry, origin));
  }

  const entryActionMatch = p.match(
    /^\/v1\/entries\/([^/]+)\/(share|unshare|restore|purge|perspective|comments)$/,
  );
  if (entryActionMatch) {
    const [, entryId, action] = entryActionMatch;
    const entry = state.entries.get(entryId);
    if (!entry || !canReadEntry(entry, user.id)) throw httpErr(404, 'NOT_FOUND', 'Entry not found');

    if (action === 'share' && method === 'POST') {
      if (entry.authorId !== user.id) throw httpErr(403, 'FORBIDDEN', 'Only the author can share');
      const space = requireCouple(user.id);
      const body = await readJson(req);
      entry.scope = 'SHARED';
      entry.coupleSpaceId = space.id;
      entry.wrappedDek = body.wrappedDek;
      entry.wrapKeyVersion = body.cskVersion || space.cskVersion;
      entry.revision += 1;
      entry.updatedAt = nowIso();
      return sendJson(res, 200, serializeEntry(entry, origin));
    }
    if (action === 'unshare' && method === 'POST') {
      if (entry.authorId !== user.id) throw httpErr(403, 'FORBIDDEN', 'Only the author can unshare');
      const body = await readJson(req);
      entry.scope = 'PERSONAL';
      entry.coupleSpaceId = null;
      entry.wrappedDek = body.wrappedDek;
      entry.wrapKeyVersion = body.umkVersion || 1;
      entry.reactions = [];
      for (const [k, v] of state.perspectives.entries()) {
        if (v.entryId === entry.id) state.perspectives.delete(k);
      }
      entry.revision += 1;
      entry.updatedAt = nowIso();
      return sendJson(res, 200, serializeEntry(entry, origin));
    }
    if (action === 'restore' && method === 'POST') {
      if (entry.authorId !== user.id) throw httpErr(403, 'FORBIDDEN', 'Forbidden');
      entry.deletedAt = null;
      entry.updatedAt = nowIso();
      return sendJson(res, 200, serializeEntry(entry, origin));
    }
    if (action === 'purge' && method === 'POST') {
      if (entry.authorId !== user.id) throw httpErr(403, 'FORBIDDEN', 'Forbidden');
      state.entries.delete(entry.id);
      return sendNoContent(res);
    }
    if (action === 'perspective') {
      if (entry.scope !== 'SHARED') throw httpErr(400, 'BAD_REQUEST', 'Not a shared entry');
      const key = `${entry.id}:${user.id}`;
      if (method === 'PUT') {
        const body = await readJson(req);
        const existing = state.perspectives.get(key);
        const now = nowIso();
        const rec = {
          id: existing?.id || uuid(),
          entryId: entry.id,
          authorId: user.id,
          ciphertext: body.ciphertext,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        };
        state.perspectives.set(key, rec);
        return sendJson(res, 200, rec);
      }
      if (method === 'DELETE') {
        state.perspectives.delete(key);
        return sendNoContent(res);
      }
    }
    if (action === 'comments') {
      if (method === 'GET') {
        const items = [...state.comments.values()]
          .filter((c) => c.entryId === entry.id)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        return sendJson(res, 200, { items });
      }
      if (method === 'POST') {
        const body = await readJson(req);
        const c = {
          id: body.id || uuid(),
          entryId: entry.id,
          authorId: user.id,
          ciphertext: body.ciphertext,
          createdAt: nowIso(),
          editedAt: null,
        };
        state.comments.set(c.id, c);
        return sendJson(res, 201, c);
      }
    }
  }

  const reactionMatch = p.match(/^\/v1\/entries\/([^/]+)\/reactions\/([^/]+)$/);
  if (reactionMatch) {
    const [, entryId, kind] = reactionMatch;
    const entry = state.entries.get(entryId);
    if (!entry || !canReadEntry(entry, user.id)) throw httpErr(404, 'NOT_FOUND', 'Entry not found');
    entry.reactions = (entry.reactions || []).filter(
      (r) => !(r.userId === user.id && r.kind === kind),
    );
    if (method === 'PUT') entry.reactions.push({ userId: user.id, kind });
    return sendNoContent(res);
  }

  const commentMatch = p.match(/^\/v1\/comments\/([^/]+)$/);
  if (commentMatch) {
    const c = state.comments.get(commentMatch[1]);
    if (!c || c.authorId !== user.id) throw httpErr(404, 'NOT_FOUND', 'Comment not found');
    if (method === 'PATCH') {
      const body = await readJson(req);
      c.ciphertext = body.ciphertext;
      c.editedAt = nowIso();
      return sendJson(res, 200, c);
    }
    if (method === 'DELETE') {
      state.comments.delete(c.id);
      return sendNoContent(res);
    }
  }

  const entryMatch = p.match(/^\/v1\/entries\/([^/]+)$/);
  if (entryMatch) {
    const entry = state.entries.get(entryMatch[1]);
    if (!entry || !canReadEntry(entry, user.id)) throw httpErr(404, 'NOT_FOUND', 'Entry not found');
    if (method === 'GET') return sendJson(res, 200, serializeEntry(entry, origin));
    if (method === 'PATCH') {
      if (entry.authorId !== user.id) throw httpErr(403, 'FORBIDDEN', 'Only author can edit');
      const body = await readJson(req);
      if (body.expectedRevision !== undefined && body.expectedRevision !== entry.revision) {
        throw httpErr(409, 'REVISION_CONFLICT', 'Entry was edited elsewhere');
      }
      if (body.ciphertext !== undefined) entry.ciphertext = body.ciphertext;
      if (body.occurredOn !== undefined) entry.occurredOn = body.occurredOn;
      if (body.status !== undefined) entry.status = body.status;
      if (body.mediaIds !== undefined) entry.mediaIds = body.mediaIds;
      entry.revision += 1;
      entry.updatedAt = nowIso();
      return sendJson(res, 200, serializeEntry(entry, origin));
    }
    if (method === 'DELETE') {
      if (entry.authorId !== user.id) throw httpErr(403, 'FORBIDDEN', 'Only author can delete');
      entry.deletedAt = nowIso();
      entry.updatedAt = nowIso();
      return sendNoContent(res);
    }
  }

  // ---- Couples ----
  if (method === 'GET' && p === '/v1/couples/current') {
    const space = requireCouple(user.id);
    return sendJson(res, 200, serializeCouple(space, user.id, origin));
  }
  if (method === 'POST' && p === '/v1/couples') {
    if (userCouple(user.id)) throw httpErr(409, 'ALREADY_IN_COUPLE', 'Already in a couple space');
    const body = await readJson(req);
    const now = nowIso();
    const space = {
      id: body.id || uuid(),
      cskVersion: 1,
      profileCipher: body.profileCipher ?? null,
      needsKeyRotation: false,
      createdAt: now,
      members: [
        {
          userId: user.id,
          role: 'OWNER',
          joinedAt: now,
          cskVersion: 1,
          wrappedCsk: body.wrappedCsk,
          sealedCsk: null,
        },
      ],
    };
    state.couples.set(space.id, space);
    return sendJson(res, 201, serializeCouple(space, user.id, origin));
  }
  if (method === 'PATCH' && p === '/v1/couples/current/profile') {
    const space = requireCouple(user.id);
    const body = await readJson(req);
    space.profileCipher = body.profileCipher;
    return sendJson(res, 200, serializeCouple(space, user.id, origin));
  }
  if (method === 'POST' && p === '/v1/couples/current/invites') {
    const space = requireCouple(user.id);
    if (space.members.length >= 2) {
      throw httpErr(409, 'COUPLE_FULL', 'This couple space already has two people');
    }
    const body = await readJson(req);
    const existing = state.invites.get(body.lookupId);
    if (existing && existing.spaceId !== space.id && new Date(existing.expiresAt).getTime() > Date.now()) {
      throw httpErr(409, 'INVITE_CODE_TAKEN', 'Please try again');
    }
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
    for (const [lid, inv] of state.invites.entries()) {
      if (inv.spaceId === space.id) state.invites.delete(lid);
    }
    state.invites.set(body.lookupId, {
      lookupId: body.lookupId,
      spaceId: space.id,
      inviterId: user.id,
      kdfSalt: body.kdfSalt,
      wrappedCsk: body.wrappedCsk,
      proofHash: sha256(body.proof),
      cskVersion: space.cskVersion,
      expiresAt,
    });
    return sendJson(res, 201, { lookupId: body.lookupId, expiresAt });
  }
  if (method === 'DELETE' && p === '/v1/couples/current/invites') {
    const space = requireCouple(user.id);
    for (const [lid, inv] of state.invites.entries()) {
      if (inv.spaceId === space.id) state.invites.delete(lid);
    }
    return sendNoContent(res);
  }
  const inviteMatch = p.match(/^\/v1\/invites\/([^/]+)(?:\/(accept|decline))?$/);
  if (inviteMatch) {
    const [, lookupId, sub] = inviteMatch;
    const inv = state.invites.get(lookupId);
    if (!inv) {
      throw httpErr(404, 'INVITE_NOT_FOUND', 'This invite code does not exist or is no longer valid');
    }
    if (new Date(inv.expiresAt).getTime() <= Date.now()) {
      state.invites.delete(lookupId);
      throw httpErr(410, 'INVITE_EXPIRED', 'This invite has expired. Ask for a new one');
    }
    if (!sub && method === 'GET') {
      const inviter = state.users.get(inv.inviterId);
      return sendJson(res, 200, {
        lookupId: inv.lookupId,
        spaceId: inv.spaceId,
        inviterName: inviter?.displayName || 'Partner',
        expiresAt: inv.expiresAt,
        kdfSalt: inv.kdfSalt,
        wrappedCsk: inv.wrappedCsk,
        cskVersion: inv.cskVersion,
      });
    }
    if (sub === 'accept' && method === 'POST') {
      if (inv.inviterId === user.id) {
        throw httpErr(409, 'OWN_INVITE', 'This is your own invite — send it to your partner');
      }
      if (userCouple(user.id)) {
        throw httpErr(409, 'ALREADY_IN_COUPLE', 'You are already in a couple space');
      }
      const body = await readJson(req);
      if (sha256(body.proof) !== inv.proofHash) {
        throw httpErr(403, 'INVALID_INVITE_CODE', 'That invite code is not right');
      }
      const space = state.couples.get(inv.spaceId);
      if (!space || space.members.length >= 2) {
        throw httpErr(409, 'COUPLE_FULL', 'This couple space already has two people');
      }
      space.members.push({
        userId: user.id,
        role: 'MEMBER',
        joinedAt: nowIso(),
        cskVersion: space.cskVersion,
        wrappedCsk: body.wrappedCsk,
        sealedCsk: null,
      });
      state.invites.delete(lookupId);
      return sendJson(res, 200, serializeCouple(space, user.id, origin));
    }
    if (sub === 'decline' && method === 'POST') {
      state.invites.delete(lookupId);
      return sendNoContent(res);
    }
  }
  if (method === 'POST' && p === '/v1/couples/current/leave') {
    const space = requireCouple(user.id);
    space.members = space.members.filter((m) => m.userId !== user.id);
    if (space.members.length === 0) state.couples.delete(space.id);
    else space.needsKeyRotation = true;
    return sendNoContent(res);
  }
  if (method === 'GET' && p === '/v1/couples/current/entry-keys') {
    const space = requireCouple(user.id);
    const items = [...state.entries.values()]
      .filter((e) => e.coupleSpaceId === space.id && e.scope === 'SHARED')
      .map((e) => ({ entryId: e.id, wrappedDek: e.wrappedDek, wrapKeyVersion: e.wrapKeyVersion }));
    return sendJson(res, 200, { cskVersion: space.cskVersion, items });
  }
  if (method === 'POST' && p === '/v1/couples/current/rotate-key') {
    const space = requireCouple(user.id);
    const body = await readJson(req);
    space.cskVersion += 1;
    space.needsKeyRotation = false;
    if (body.profileCipher) space.profileCipher = body.profileCipher;
    const me = space.members.find((m) => m.userId === user.id);
    if (me) {
      me.wrappedCsk = body.wrappedCsk;
      me.cskVersion = space.cskVersion;
    }
    for (const rw of body.rewraps || []) {
      const e = state.entries.get(rw.entryId);
      if (e && e.coupleSpaceId === space.id) {
        e.wrappedDek = rw.wrappedDek;
        e.wrapKeyVersion = space.cskVersion;
      }
    }
    return sendJson(res, 200, serializeCouple(space, user.id, origin));
  }
  if (method === 'PUT' && p === '/v1/couples/current/my-key') {
    const space = requireCouple(user.id);
    const body = await readJson(req);
    const me = space.members.find((m) => m.userId === user.id);
    if (me) {
      me.wrappedCsk = body.wrappedCsk;
      me.sealedCsk = null;
      me.cskVersion = body.cskVersion;
    }
    return sendJson(res, 200, serializeCouple(space, user.id, origin));
  }
  if (method === 'POST' && p === '/v1/couples/current/reshare') {
    const space = requireCouple(user.id);
    const body = await readJson(req);
    const target = space.members.find((m) => m.userId === body.userId);
    if (target) target.sealedCsk = body.sealedCsk;
    return sendNoContent(res);
  }

  // ---- Rituals: Daily Question ----
  if (method === 'GET' && p === '/v1/couples/current/daily-question') {
    const space = requireCouple(user.id);
    const dateStr = url.searchParams.get('date') || todayIso();
    const promptId = url.searchParams.get('promptId') || undefined;
    return sendJson(res, 200, buildDailyQuestionStatus(space, dateStr, user.id, promptId));
  }
  if (method === 'PUT' && p === '/v1/couples/current/daily-question') {
    const space = requireCouple(user.id);
    const body = await readJson(req);
    const key = `${space.id}:${body.promptDate}:${user.id}`;
    const existing = state.dailyAnswers.get(key);
    const now = nowIso();
    state.dailyAnswers.set(key, {
      id: existing?.id || uuid(),
      coupleSpaceId: space.id,
      promptDate: body.promptDate,
      promptId: body.promptId,
      authorId: user.id,
      ciphertext: body.ciphertext,
      cskVersion: body.cskVersion,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
    return sendJson(
      res,
      200,
      buildDailyQuestionStatus(space, body.promptDate, user.id, body.promptId),
    );
  }
  if (method === 'GET' && p === '/v1/couples/current/daily-question/history') {
    const space = requireCouple(user.id);
    const dates = new Set();
    for (const a of state.dailyAnswers.values()) {
      if (a.coupleSpaceId === space.id) dates.add(a.promptDate);
    }
    const items = [...dates]
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 30)
      .map((d) => buildDailyQuestionStatus(space, d, user.id));
    return sendJson(res, 200, { items });
  }

  // ---- Rituals: Pulses ----
  if (method === 'GET' && p === '/v1/couples/current/pulses') {
    const space = requireCouple(user.id);
    const items = [...state.pulses.values()].filter((x) => x.coupleSpaceId === space.id);
    return sendJson(res, 200, { items });
  }
  if (method === 'PUT' && p === '/v1/couples/current/pulse') {
    const space = requireCouple(user.id);
    const body = await readJson(req);
    const rec = {
      coupleSpaceId: space.id,
      userId: user.id,
      ciphertext: body.ciphertext,
      cskVersion: body.cskVersion,
      updatedAt: nowIso(),
    };
    state.pulses.set(`${space.id}:${user.id}`, rec);
    return sendJson(res, 200, rec);
  }

  // ---- Rituals: Love Notes ----
  if (method === 'GET' && p === '/v1/couples/current/love-notes') {
    const space = requireCouple(user.id);
    const items = [...state.loveNotes.values()]
      .filter((n) => n.coupleSpaceId === space.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sendJson(res, 200, { items });
  }
  if (method === 'POST' && p === '/v1/couples/current/love-notes') {
    const space = requireCouple(user.id);
    const body = await readJson(req);
    const note = {
      id: body.id || uuid(),
      coupleSpaceId: space.id,
      authorId: user.id,
      ciphertext: body.ciphertext,
      cskVersion: body.cskVersion,
      seenAt: null,
      createdAt: nowIso(),
    };
    state.loveNotes.set(note.id, note);
    return sendJson(res, 201, note);
  }
  const noteSeenMatch = p.match(/^\/v1\/couples\/current\/love-notes\/([^/]+)\/seen$/);
  if (method === 'POST' && noteSeenMatch) {
    const space = requireCouple(user.id);
    const n = state.loveNotes.get(noteSeenMatch[1]);
    if (!n || n.coupleSpaceId !== space.id) throw httpErr(404, 'NOT_FOUND', 'Note not found');
    if (n.authorId !== user.id && !n.seenAt) n.seenAt = nowIso();
    return sendJson(res, 200, n);
  }
  const noteDelMatch = p.match(/^\/v1\/couples\/current\/love-notes\/([^/]+)$/);
  if (method === 'DELETE' && noteDelMatch) {
    const space = requireCouple(user.id);
    const n = state.loveNotes.get(noteDelMatch[1]);
    if (n && n.coupleSpaceId === space.id && n.authorId === user.id) {
      state.loveNotes.delete(n.id);
    }
    return sendNoContent(res);
  }

  // ---- Rituals: Milestones ----
  if (method === 'GET' && p === '/v1/couples/current/milestones') {
    const space = requireCouple(user.id);
    const items = [...state.milestones.values()]
      .filter((m) => m.coupleSpaceId === space.id)
      .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
    return sendJson(res, 200, { items });
  }
  if (method === 'POST' && p === '/v1/couples/current/milestones') {
    const space = requireCouple(user.id);
    const body = await readJson(req);
    if (body.pinned) {
      for (const m of state.milestones.values()) {
        if (m.coupleSpaceId === space.id) m.pinned = false;
      }
    }
    const now = nowIso();
    const m = {
      id: body.id || uuid(),
      coupleSpaceId: space.id,
      createdById: user.id,
      kind: body.kind,
      targetDate: body.targetDate,
      recurrence: body.recurrence || 'ONCE',
      pinned: !!body.pinned,
      ciphertext: body.ciphertext,
      cskVersion: body.cskVersion,
      createdAt: now,
      updatedAt: now,
    };
    state.milestones.set(m.id, m);
    return sendJson(res, 201, m);
  }
  const milestoneMatch = p.match(/^\/v1\/couples\/current\/milestones\/([^/]+)$/);
  if (milestoneMatch) {
    const space = requireCouple(user.id);
    const m = state.milestones.get(milestoneMatch[1]);
    if (!m || m.coupleSpaceId !== space.id) throw httpErr(404, 'NOT_FOUND', 'Milestone not found');
    if (method === 'PATCH') {
      const body = await readJson(req);
      if (body.pinned === true) {
        for (const other of state.milestones.values()) {
          if (other.coupleSpaceId === space.id) other.pinned = false;
        }
      }
      if (body.pinned !== undefined) m.pinned = !!body.pinned;
      if (body.targetDate !== undefined) m.targetDate = body.targetDate;
      if (body.recurrence !== undefined) m.recurrence = body.recurrence;
      if (body.kind !== undefined) m.kind = body.kind;
      if (body.ciphertext !== undefined) m.ciphertext = body.ciphertext;
      m.updatedAt = nowIso();
      return sendJson(res, 200, m);
    }
    if (method === 'DELETE') {
      state.milestones.delete(m.id);
      return sendNoContent(res);
    }
  }

  // ---- Rituals: Bucket List ----
  if (method === 'GET' && p === '/v1/couples/current/bucket') {
    const space = requireCouple(user.id);
    const items = [...state.bucketItems.values()]
      .filter((b) => b.coupleSpaceId === space.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sendJson(res, 200, { items });
  }
  if (method === 'POST' && p === '/v1/couples/current/bucket') {
    const space = requireCouple(user.id);
    const body = await readJson(req);
    const now = nowIso();
    const item = {
      id: body.id || uuid(),
      coupleSpaceId: space.id,
      createdById: user.id,
      status: 'OPEN',
      completedAt: null,
      linkedEntryId: null,
      ciphertext: body.ciphertext,
      cskVersion: body.cskVersion,
      createdAt: now,
      updatedAt: now,
    };
    state.bucketItems.set(item.id, item);
    return sendJson(res, 201, item);
  }
  const bucketMatch = p.match(/^\/v1\/couples\/current\/bucket\/([^/]+)$/);
  if (bucketMatch) {
    const space = requireCouple(user.id);
    const b = state.bucketItems.get(bucketMatch[1]);
    if (!b || b.coupleSpaceId !== space.id) throw httpErr(404, 'NOT_FOUND', 'Bucket item not found');
    if (method === 'PATCH') {
      const body = await readJson(req);
      if (body.status !== undefined) {
        b.status = body.status;
        b.completedAt = body.status === 'DONE' ? nowIso() : null;
      }
      if (body.linkedEntryId !== undefined) b.linkedEntryId = body.linkedEntryId;
      if (body.ciphertext !== undefined) b.ciphertext = body.ciphertext;
      b.updatedAt = nowIso();
      return sendJson(res, 200, b);
    }
    if (method === 'DELETE') {
      state.bucketItems.delete(b.id);
      return sendNoContent(res);
    }
  }

  // ---- Rituals: Time Capsules ----
  if (method === 'GET' && p === '/v1/capsules') {
    const space = userCouple(user.id);
    const todayStr = todayIso();
    const items = [...state.capsules.values()]
      .filter(
        (c) =>
          c.authorId === user.id ||
          (c.scope === 'SHARED' && space && c.coupleSpaceId === space.id),
      )
      .sort((a, b) => a.unlockOn.localeCompare(b.unlockOn))
      .map((c) => serializeCapsule(c, todayStr));
    return sendJson(res, 200, { items });
  }
  if (method === 'POST' && p === '/v1/capsules') {
    const body = await readJson(req);
    const scope = body.scope || 'PERSONAL';
    const space = scope === 'SHARED' ? requireCouple(user.id) : null;
    const cap = {
      id: body.id || uuid(),
      authorId: user.id,
      scope,
      coupleSpaceId: space?.id ?? null,
      unlockOn: body.unlockOn,
      openedAt: null,
      hintCipher: body.hintCipher ?? null,
      ciphertext: body.ciphertext,
      wrappedDek: body.wrappedDek,
      wrapKeyVersion: body.wrapKeyVersion || 1,
      createdAt: nowIso(),
    };
    state.capsules.set(cap.id, cap);
    return sendJson(res, 201, serializeCapsule(cap));
  }
  const capOpenMatch = p.match(/^\/v1\/capsules\/([^/]+)\/open$/);
  if (method === 'POST' && capOpenMatch) {
    const cap = state.capsules.get(capOpenMatch[1]);
    const space = userCouple(user.id);
    const allowed =
      cap &&
      (cap.authorId === user.id ||
        (cap.scope === 'SHARED' && space && cap.coupleSpaceId === space.id));
    if (!allowed) throw httpErr(404, 'NOT_FOUND', 'Capsule not found');
    if (cap.unlockOn > todayIso()) {
      throw httpErr(403, 'CAPSULE_LOCKED', 'This time capsule cannot be opened yet');
    }
    if (!cap.openedAt) cap.openedAt = nowIso();
    return sendJson(res, 200, serializeCapsule(cap));
  }
  const capDelMatch = p.match(/^\/v1\/capsules\/([^/]+)$/);
  if (method === 'DELETE' && capDelMatch) {
    const cap = state.capsules.get(capDelMatch[1]);
    if (cap && cap.authorId === user.id) state.capsules.delete(cap.id);
    return sendNoContent(res);
  }

  // ---- Subscription & Vietnam Billing (VietQR / MoMo / VNPay) ----
  if (method === 'GET' && p === '/v1/billing/subscription') {
    return sendJson(res, 200, resolveSubscriptionSnapshot(user.id));
  }

  if (method === 'POST' && p === '/v1/billing/checkout') {
    const body = await readJson(req);
    const tier = body.tier === 'ULTRA' ? 'ULTRA' : body.tier === 'PLUS' ? 'PLUS' : null;
    const cycle = body.cycle === 'YEARLY' ? 'YEARLY' : body.cycle === 'MONTHLY' ? 'MONTHLY' : null;
    const provider =
      body.provider === 'VIETQR' || body.provider === 'MOMO' || body.provider === 'VNPAY'
        ? body.provider
        : null;
    if (!tier || !cycle || !provider) {
      throw httpErr(400, 'BAD_REQUEST', 'Invalid tier, cycle, or payment provider');
    }
    const amountVnd = VND_PRICES[tier][cycle];
    const orderCode = generateOrderCode();
    const providerCfg = getProviderConfigStatus()[provider];
    const sandboxMode = !providerCfg.liveConfigured;
    const space = userCouple(user.id);
    const now = nowIso();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const vietqr = provider === 'VIETQR' ? buildVietQrPayload(orderCode, amountVnd) : null;
    const checkoutUrl =
      provider === 'MOMO'
        ? `${origin}/profile/billing?checkout=${encodeURIComponent(orderCode)}&provider=MOMO`
        : provider === 'VNPAY'
          ? `${origin}/profile/billing?checkout=${encodeURIComponent(orderCode)}&provider=VNPAY`
          : null;

    const order = {
      id: uuid(),
      orderCode,
      userId: user.id,
      coupleSpaceId: space?.id ?? null,
      tier,
      cycle,
      amountVnd,
      provider,
      status: 'PENDING',
      sandboxMode,
      vietqr,
      checkoutUrl,
      expiresAt,
      paidAt: null,
      createdAt: now,
    };
    state.paymentOrders.set(orderCode, order);
    return sendJson(res, 201, { order });
  }

  const sandboxConfirmMatch = p.match(/^\/v1\/billing\/orders\/([A-Z0-9-]+)\/sandbox-confirm$/);
  if (method === 'POST' && sandboxConfirmMatch) {
    const order = state.paymentOrders.get(sandboxConfirmMatch[1]);
    if (!order || order.userId !== user.id) {
      throw httpErr(404, 'ORDER_NOT_FOUND', 'Payment order not found');
    }
    if (!order.sandboxMode) {
      throw httpErr(403, 'SANDBOX_DISABLED', 'Sandbox confirmation is disabled for live orders');
    }
    // Exercise the exact same cryptographic signature & idempotency path as production webhooks.
    const providerTxId = `SBX-${Date.now()}-${order.orderCode}`;
    if (order.provider === 'VNPAY') {
      const secret = getWebhookSecret('VNPAY');
      const vnpPayload = {
        vnp_Amount: String(order.amountVnd * 100),
        vnp_ResponseCode: '00',
        vnp_TransactionNo: providerTxId,
        vnp_TxnRef: order.orderCode,
      };
      const hash = signVNPay(vnpPayload, secret);
      if (!verifyVNPaySignature({ ...vnpPayload, vnp_SecureHash: hash }, secret)) {
        throw httpErr(500, 'SIGNATURE_ERROR', 'Internal signature check failed');
      }
    } else {
      const secret = getWebhookSecret(order.provider);
      const raw = JSON.stringify({
        orderCode: order.orderCode,
        amountVnd: order.amountVnd,
        providerTxId,
      });
      const sig = signHmacSha256(raw, secret);
      if (!verifyHmacSha256(raw, sig, secret)) {
        throw httpErr(500, 'SIGNATURE_ERROR', 'Internal signature check failed');
      }
    }
    activateOrderFromWebhook({
      provider: order.provider,
      providerTxId,
      orderCode: order.orderCode,
      amountVnd: order.amountVnd,
    });
    return sendJson(res, 200, resolveSubscriptionSnapshot(user.id));
  }

  if (method === 'POST' && p === '/v1/billing/subscription/cancel') {
    const sub = state.subscriptions.get(user.id);
    if (sub) {
      sub.status = 'CANCELED';
    }
    return sendJson(res, 200, resolveSubscriptionSnapshot(user.id));
  }

  // ---- Dating: Saved Places & Couple Memory Map (E2EE + Server Quota Guard) ----
  if (method === 'GET' && p === '/v1/couples/current/places') {
    const scopeId = datingScopeId(user.id);
    const items = [...state.places.values()]
      .filter((pl) => pl.coupleSpaceId === scopeId || pl.createdById === user.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return sendJson(res, 200, { items });
  }
  if (method === 'POST' && p === '/v1/couples/current/places') {
    const sub = resolveSubscriptionSnapshot(user.id);
    if (
      sub.limits.maxPlaces !== null &&
      sub.usage.placesCount >= sub.limits.maxPlaces
    ) {
      throw httpErr(
        402,
        'PLAN_LIMIT_REACHED',
        `Free plan allows up to ${sub.limits.maxPlaces} saved date spots. Upgrade to Limy Plus for unlimited places.`,
      );
    }
    const body = await readJson(req);
    const scopeId = datingScopeId(user.id);
    const now = nowIso();
    const rec = {
      id: body.id || uuid(),
      coupleSpaceId: scopeId,
      createdById: user.id,
      cityCode: body.cityCode || 'HCM',
      status: body.status === 'VISITED' ? 'VISITED' : 'WISHLIST',
      visitedAt: body.visitedAt ?? null,
      linkedEntryId: null,
      ciphertext: body.ciphertext,
      cskVersion: body.cskVersion || 1,
      createdAt: now,
      updatedAt: now,
    };
    state.places.set(rec.id, rec);
    return sendJson(res, 201, rec);
  }
  const placeMatch = p.match(/^\/v1\/couples\/current\/places\/([^/]+)$/);
  if (placeMatch) {
    const scopeId = datingScopeId(user.id);
    const pl = state.places.get(placeMatch[1]);
    if (!pl || (pl.coupleSpaceId !== scopeId && pl.createdById !== user.id)) {
      throw httpErr(404, 'NOT_FOUND', 'Place not found');
    }
    if (method === 'PATCH') {
      const body = await readJson(req);
      if (body.cityCode !== undefined) pl.cityCode = body.cityCode;
      if (body.status !== undefined) {
        pl.status = body.status;
        if (body.status === 'VISITED' && !pl.visitedAt) pl.visitedAt = todayIso();
        if (body.status === 'WISHLIST') pl.visitedAt = null;
      }
      if (body.visitedAt !== undefined) pl.visitedAt = body.visitedAt;
      if (body.linkedEntryId !== undefined) pl.linkedEntryId = body.linkedEntryId;
      if (body.ciphertext !== undefined) pl.ciphertext = body.ciphertext;
      pl.updatedAt = nowIso();
      return sendJson(res, 200, pl);
    }
    if (method === 'DELETE') {
      state.places.delete(pl.id);
      return sendNoContent(res);
    }
  }

  // ---- Dating: Itinerary Date Plans (E2EE + Server Quota Guard) ----
  if (method === 'GET' && p === '/v1/couples/current/plans') {
    const scopeId = datingScopeId(user.id);
    const items = [...state.datePlans.values()]
      .filter((dp) => dp.coupleSpaceId === scopeId || dp.createdById === user.id)
      .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate));
    return sendJson(res, 200, { items });
  }
  if (method === 'POST' && p === '/v1/couples/current/plans') {
    const sub = resolveSubscriptionSnapshot(user.id);
    if (
      sub.limits.maxMonthlyPlans !== null &&
      sub.usage.monthlyPlansCount >= sub.limits.maxMonthlyPlans
    ) {
      throw httpErr(
        402,
        'PLAN_LIMIT_REACHED',
        `Free plan allows up to ${sub.limits.maxMonthlyPlans} date plans per month. Upgrade to Limy Plus for unlimited plans.`,
      );
    }
    const body = await readJson(req);
    const scopeId = datingScopeId(user.id);
    const now = nowIso();
    const rec = {
      id: body.id || uuid(),
      coupleSpaceId: scopeId,
      createdById: user.id,
      plannedDate: body.plannedDate || todayIso(),
      status: body.status === 'DONE' ? 'DONE' : 'PLANNED',
      ciphertext: body.ciphertext,
      cskVersion: body.cskVersion || 1,
      createdAt: now,
      updatedAt: now,
    };
    state.datePlans.set(rec.id, rec);
    return sendJson(res, 201, rec);
  }
  const planMatch = p.match(/^\/v1\/couples\/current\/plans\/([^/]+)$/);
  if (planMatch) {
    const scopeId = datingScopeId(user.id);
    const dp = state.datePlans.get(planMatch[1]);
    if (!dp || (dp.coupleSpaceId !== scopeId && dp.createdById !== user.id)) {
      throw httpErr(404, 'NOT_FOUND', 'Date plan not found');
    }
    if (method === 'PATCH') {
      const body = await readJson(req);
      if (body.plannedDate !== undefined) dp.plannedDate = body.plannedDate;
      if (body.status !== undefined) dp.status = body.status;
      if (body.ciphertext !== undefined) dp.ciphertext = body.ciphertext;
      dp.updatedAt = nowIso();
      return sendJson(res, 200, dp);
    }
    if (method === 'DELETE') {
      state.datePlans.delete(dp.id);
      return sendNoContent(res);
    }
  }

  // ---- Dating: Partner "Forget-me-not" Notes (E2EE + Server Quota Guard) ----
  if (method === 'GET' && p === '/v1/couples/current/partner-notes') {
    const scopeId = datingScopeId(user.id);
    const items = [...state.partnerNotes.values()]
      .filter((n) => n.coupleSpaceId === scopeId || n.authorId === user.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return sendJson(res, 200, { items });
  }
  if (method === 'POST' && p === '/v1/couples/current/partner-notes') {
    const sub = resolveSubscriptionSnapshot(user.id);
    if (
      sub.limits.maxPartnerNotes !== null &&
      sub.usage.partnerNotesCount >= sub.limits.maxPartnerNotes
    ) {
      throw httpErr(
        402,
        'PLAN_LIMIT_REACHED',
        `Free plan allows up to ${sub.limits.maxPartnerNotes} partner notes. Upgrade to Limy Plus for unlimited notes.`,
      );
    }
    const body = await readJson(req);
    const scopeId = datingScopeId(user.id);
    const now = nowIso();
    const rec = {
      id: body.id || uuid(),
      coupleSpaceId: scopeId,
      authorId: user.id,
      subjectUserId: body.subjectUserId || user.id,
      category: body.category || 'FOOD',
      ciphertext: body.ciphertext,
      cskVersion: body.cskVersion || 1,
      createdAt: now,
      updatedAt: now,
    };
    state.partnerNotes.set(rec.id, rec);
    return sendJson(res, 201, rec);
  }
  const partnerNoteMatch = p.match(/^\/v1\/couples\/current\/partner-notes\/([^/]+)$/);
  if (partnerNoteMatch) {
    const scopeId = datingScopeId(user.id);
    const pn = state.partnerNotes.get(partnerNoteMatch[1]);
    if (!pn || (pn.coupleSpaceId !== scopeId && pn.authorId !== user.id)) {
      throw httpErr(404, 'NOT_FOUND', 'Partner note not found');
    }
    if (method === 'PATCH') {
      const body = await readJson(req);
      if (body.category !== undefined) pn.category = body.category;
      if (body.ciphertext !== undefined) pn.ciphertext = body.ciphertext;
      pn.updatedAt = nowIso();
      return sendJson(res, 200, pn);
    }
    if (method === 'DELETE') {
      state.partnerNotes.delete(pn.id);
      return sendNoContent(res);
    }
  }

  // ---- Reports ----
  if (method === 'POST' && p === '/v1/reports') {
    const body = await readJson(req);
    state.reports.push({ id: uuid(), reporterId: user.id, ...body, createdAt: nowIso() });
    return sendJson(res, 201, { id: uuid() });
  }

  throw httpErr(404, 'NOT_FOUND', `Route not found: ${method} ${p}`);
}

// ---- OAuth Callback Handler (/auth/callback and /auth/callback/) ----

async function handleOAuthCallback(req, res, url) {
  const error = url.searchParams.get('error') || undefined;
  const errorDesc = url.searchParams.get('error_description') || undefined;
  const code = url.searchParams.get('code') || undefined;
  const incomingState = url.searchParams.get('state') || undefined;
  const cookies = parseCookies(req);
  const stateNonce = cookies[STATE_COOKIE_NAME];
  const clearStateHeader = buildStateCookie('', true);

  if (error || !code) {
    return sendHtml(
      res,
      400,
      renderOAuthCallbackHtml(false, {
        errorMessage: errorDesc || error || 'Sign-in was cancelled',
      }),
      { 'Set-Cookie': clearStateHeader },
    );
  }

  const pending = consumeOAuthState(incomingState, stateNonce);
  if (!pending) {
    return sendHtml(
      res,
      400,
      renderOAuthCallbackHtml(false, {
        errorMessage: 'Sign-in session expired or state mismatch. Please try again.',
      }),
      { 'Set-Cookie': clearStateHeader },
    );
  }

  try {
    const profile = await exchangeCodeAndFetchProfile(pending.provider, code, pending.codeVerifier);
    const user = findOrCreateSsoUser(profile, pending.locale);
    const { refreshToken } = createWebSession(user, `${getProviderConfig(pending.provider)?.name || 'SSO'} · Web`);
    return sendHtml(res, 200, renderOAuthCallbackHtml(true, { provider: pending.provider }), {
      'Set-Cookie': [clearStateHeader, setRefreshCookie(refreshToken)],
    });
  } catch (err) {
    console.error('[limy-oauth] callback error:', err);
    // Avoid 502/503/504: AI Studio's Nginx proxy intercepts them with warmup.html.
    return sendHtml(
      res,
      500,
      renderOAuthCallbackHtml(false, {
        provider: pending.provider,
        errorMessage: err instanceof Error ? err.message : 'Sign-in failed',
      }),
      { 'Set-Cookie': clearStateHeader },
    );
  }
}

// ---- Static SPA Server ----

function serveStatic(req, res, url) {
  let relPath = decodeURIComponent(url.pathname);
  if (relPath === '/') relPath = '/index.html';
  const candidate = path.resolve(DIST_DIR, '.' + relPath);
  if (candidate !== DIST_DIR && !candidate.startsWith(DIST_DIR + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  let filePath = candidate;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // Expo SPA fallback for client routes
    filePath = path.join(DIST_DIR, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Limy web bundle not built yet. Run "npm run build" first.');
  }
  const ext = path.extname(filePath).toLowerCase();
  const isImmutable = relPath.startsWith('/_expo/') || relPath.startsWith('/assets/');
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': isImmutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
}

// ---- HTTP Server ----

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (
      (req.method === 'GET' || req.method === 'HEAD') &&
      (url.pathname === CALLBACK_PATH || url.pathname === `${CALLBACK_PATH}/`)
    ) {
      await handleOAuthCallback(req, res, url);
      return;
    }
    if (
      url.pathname.startsWith('/v1/') ||
      url.pathname.startsWith('/_storage/') ||
      url.pathname === '/health'
    ) {
      await handleApi(req, res, url);
      return;
    }
    serveStatic(req, res, url);
  } catch (err) {
    const status = err?.status || 500;
    const code = err?.code || 'INTERNAL_ERROR';
    const message = status >= 500 ? 'Internal server error' : err?.message || 'Request failed';
    if (status >= 500) console.error('[limy-server]', err);
    if (!res.headersSent) {
      sendJson(res, status, { error: { code, message } });
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[limy] Server listening on http://${HOST}:${PORT}`);
});
