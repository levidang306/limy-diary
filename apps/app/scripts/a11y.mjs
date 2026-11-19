#!/usr/bin/env node
/**
 * Accessibility scan of the web app with axe-core (WCAG 2.2 A/AA + best practices), in light and
 * dark mode. Run it against a dev server and API:
 *
 *   pnpm --filter @limy/app a11y                  # app on :8081, API on :4000, system Chrome
 *   A11Y_APP_URL=… A11Y_API_URL=… CHROME_PATH=… pnpm --filter @limy/app a11y
 *
 * It creates a throwaway account through the real sign-up and diary-setup screens, scans the
 * signed-in screens, then deletes the account (DELETE /v1/me), so it leaves nothing behind.
 * Exits 1 when axe reports any violation.
 */
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright-core';

const APP = (process.env.A11Y_APP_URL ?? 'http://localhost:8081').replace(/\/$/, '');
const API = (process.env.A11Y_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH;
const ONLY = process.env.A11Y_ONLY; // optional substring filter on paths
const SHOTS = process.env.A11Y_SHOTS; // optional folder for screenshots of failing pages
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

const PUBLIC = ['/sign-in', '/sign-up', '/forgot-password', '/privacy', '/terms'];
const SIGNED_IN = [
  '/',
  '/diary',
  '/diary/write',
  '/diary/our',
  '/diary/drafts',
  '/diary/trash',
  '/memories',
  '/memories/film',
  '/profile',
  '/profile/couple',
  '/profile/diary-lock',
  '/profile/password',
  '/profile/devices',
  '/profile/export',
  '/profile/report',
  '/profile/delete-account',
];

const stamp = Date.now();
const account = {
  name: 'A11y Check',
  email: `a11y.${stamp}@example.test`,
  password: `a11y-pass-${stamp}`,
  passphrase: `quiet orange lantern ${stamp}`,
};

/** rule id → { impact, help, pages: Set, sample } */
const found = new Map();
let clientSide = false;

async function scan(page, path, scheme) {
  if (ONLY && !path.includes(ONLY)) return;
  await page.emulateMedia({ colorScheme: scheme });
  if (clientSide) {
    // In-app navigation: a full reload per page would restore the session each time and hit the
    // API's refresh rate limit (30/min) long before the scan is done.
    await page.evaluate((p) => {
      window.history.pushState({}, '', p);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, path);
    await page.waitForLoadState('networkidle');
  } else {
    await page.goto(APP + path, { waitUntil: 'networkidle' });
  }
  await page.waitForSelector('main h1', { timeout: 5_000 }).catch(() => undefined);
  await page.waitForTimeout(400);
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  if (SHOTS && violations.length) {
    await page.screenshot({ path: `${SHOTS}/${scheme}${path.replace(/\//g, '_') || '_'}.png` });
  }
  for (const v of violations) {
    const entry = found.get(v.id) ?? {
      impact: v.impact,
      help: v.help,
      pages: new Set(),
      samples: [],
    };
    entry.pages.add(`${path} (${scheme})`);
    for (const n of v.nodes.slice(0, 2)) {
      if (entry.samples.length < 4) {
        entry.samples.push(
          `${n.html.slice(0, 160)}\n      ${(n.failureSummary ?? '').split('\n')[1]?.trim() ?? ''}`,
        );
      }
    }
    found.set(v.id, entry);
  }
  process.stdout.write(`${violations.length ? '✗' : '✓'} ${path} (${scheme})\n`);
}

async function signUp(page) {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(`${APP}/sign-up`, { waitUntil: 'networkidle' });
  await page.getByLabel('Your name').fill(account.name);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await page.getByLabel('Diary passphrase').fill(account.passphrase);
  await page.getByLabel('Type it again').fill(account.passphrase);
  await page.getByRole('button', { name: 'Continue' }).click();

  const codeLabel = await page.getByTestId('recovery-code').getAttribute('aria-label', {
    timeout: 60_000, // key derivation (Argon2id) takes a moment
  });
  const groups = codeLabel.match(/\b[A-Z0-9]{4}\b/g);
  await page.getByRole('button', { name: 'I’ve saved it' }).click();
  const n = Number((await page.getByText(/Type group \d+/).textContent()).match(/\d+/)[0]);
  await page.getByLabel(`Group ${n}`).fill(groups[n - 1]);
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.waitForURL((u) => u.pathname === '/', { timeout: 30_000 });
}

async function deleteAccount() {
  const login = await fetch(`${API}/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: account.email,
      password: account.password,
      device: { name: 'a11y scan', platform: 'WEB' },
    }),
  });
  if (!login.ok) throw new Error(`login for cleanup failed: ${login.status}`);
  const { accessToken } = await login.json();
  const del = await fetch(`${API}/v1/me`, {
    method: 'DELETE',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ password: account.password }),
  });
  if (!del.ok) throw new Error(`account deletion failed: ${del.status}`);
}

const browser = await chromium.launch(CHROME ? { executablePath: CHROME } : { channel: 'chrome' });
let signedUp = false;
let failure = null;
try {
  const context = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  for (const scheme of ['light', 'dark']) for (const p of PUBLIC) await scan(page, p, scheme);

  await signUp(page);
  signedUp = true;
  clientSide = true;
  for (const scheme of ['light', 'dark']) for (const p of SIGNED_IN) await scan(page, p, scheme);

  // Phone width: the tab bar and stacked layouts.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const p of ['/', '/diary', '/memories', '/profile']) await scan(page, p, 'light');
} catch (e) {
  failure = e;
} finally {
  await browser.close();
  if (signedUp) await deleteAccount().catch((e) => console.error(`cleanup: ${e.message}`));
}

if (failure) console.error(`\nScan stopped early: ${failure.message.split('\n')[0]}`);
if (!found.size) {
  console.log('\nNo accessibility violations found.');
  process.exit(failure ? 1 : 0);
}
console.log(`\n${found.size} rule(s) violated:\n`);
for (const [id, v] of found) {
  console.log(`● ${id} [${v.impact}] ${v.help}`);
  console.log(
    `  on ${[...v.pages].slice(0, 6).join(', ')}${v.pages.size > 6 ? ` … +${v.pages.size - 6}` : ''}`,
  );
  for (const s of v.samples) console.log(`    - ${s}`);
}
process.exit(1);
