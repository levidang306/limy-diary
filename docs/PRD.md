# Limy – Product Requirements Document (MVP)

**Limy – A little diary for two.**
Status: Draft v0.1 · 2026-11-13 · Owner: founder

## 1. Problem

Couples' shared memories are scattered across chat histories, camera rolls and social media — noisy, not private, and impossible to turn into something keepsake-worthy. Diary apps are built for one person; couple apps focus on chat, games or reminders. Nothing gives two people a calm, private place to write — alone and together — and later hold the result as a book.

## 2. Target users

- **Primary:** couples aged 18–35 in a committed relationship, smartphone-first, already sharing photos daily; strong sub-segment: long-distance couples.
- **Secondary:** newly married couples wanting a record of the first years; people who journal privately and want a light shared layer.
- Initial market: English + Vietnamese (founder's market). i18n from day one.

## 3. Goals & success metrics (beta, first 90 days)

| Goal                     | Metric                                                         | Target (hypothesis) |
| ------------------------ | -------------------------------------------------------------- | ------------------- |
| Couples actually pair up | % signups who complete couple pairing within 7 days            | ≥ 40 %              |
| Habit forms              | Week-4 retention of paired users                               | ≥ 25 %              |
| Writing happens          | Median entries per active couple per week                      | ≥ 3                 |
| Export is valued         | % of couples active 60+ days who generate a PDF                | ≥ 20 %              |
| Trust                    | Crash-free sessions ≥ 99.5 %, zero cross-couple data incidents | hard requirement    |

Non-goals for MVP: chat/messaging, social feed or discovery, more than 2 members per space, payments, AI, widgets, physical book printing, realtime collaboration.

## 4. Product principles

Calm (no streak guilt, no badges), private by default, two taps to capture a moment, beautiful output.

## 5. MVP scope — user stories & acceptance criteria

### 5.1 Account (Auth)

- **US-A1** As a new user I can sign up with email + password or Google. _AC:_ email verification sent; Google auto-verifies; duplicate emails rejected without revealing account existence on login/forgot.
- **US-A2** I can log in/out on multiple devices and see/revoke my devices.
- **US-A3** I can reset a forgotten login password by email; my diary stays readable (see ENCRYPTION §6.3).
- **US-A4** I can set display name and avatar.
- **US-A5** I can delete my account (30-day grace, clear explanation of what my partner keeps/loses).

### 5.2 Diary lock (E2EE onboarding)

- **US-K1** After first login I create a diary passphrase and receive a recovery code I must confirm saving. Copy explains "Limy cannot reset this for you".
- **US-K2** On a new device I unlock with my passphrase or recovery code.
- **US-K3** I can change my passphrase and regenerate my recovery code from a logged-in device.

### 5.3 Couple space

- **US-C1** I can create our space and invite my partner by link (share sheet) or a 16-character code.
- **US-C2** My partner sees who invited them and can accept or decline. Invites expire after 7 days and are single-use.
- **US-C3** We both see a couple header: two avatars, names, "together for N days" (from an optional start date only we can read).
- **US-C4** Either of us can leave. Double confirmation, explains: leaver loses access immediately; the remaining partner keeps shared memories; you can export first.
- Rule: one active couple space per user; max 2 members.

### 5.4 Personal diary

- **US-P1** I can write an entry with text, up to 10 photos, a mood (5 options), and a date (defaults to now, can backdate).
- **US-P2** Drafts autosave locally every few seconds and sync as encrypted drafts.
- **US-P3** I can edit and delete my entries (deleted = recoverable for 30 days from "Recently deleted").
- **US-P4** I can browse by date (calendar with dots) and search my entries by keyword (on-device search).
- **US-P5** Entries are private by default; nothing personal is ever visible to my partner unless I tap **Share with partner** and confirm.

### 5.5 Shared diary

- **US-S1** Either of us can write a shared entry (text + photos + mood); both see it with author + date.
- **US-S2** Only the author can edit/delete a shared entry.
- **US-S3** We can react (5 reactions) and comment on shared entries.
- **US-S4** My partner gets a push notification "Minh shared a new memory" (no content in the notification).

### 5.6 Memory timeline

- **US-T1** "Memories" tab shows a chronological feed with day/month/year zoom; month and year views show photo-collage tiles with counts.
- **US-T2** Filter: All / Mine / Ours. Search by keyword or jump to date.

### 5.7 Photos

- **US-M1** Pick multiple photos or take one; preview, reorder, remove before posting.
- **US-M2** Photos are resized/compressed on device (≤ 2048 px), EXIF/location stripped, encrypted, uploaded with progress; failed uploads retry and never lose the draft.
- **US-M3** Formats: JPEG, PNG, HEIC/HEIF (converted on device), WebP. No video in MVP.
- **US-M4** Free storage quota: 2 GB per user (hypothesis; configurable).

### 5.8 Export Our Journey (PDF)

- **US-E1** I choose a type: My Diary · Our Memories · Our Complete Journey (my personal + shared) · a month · a year; or a custom date range.
- **US-E2** I choose template (2 at launch: "Polaroid" & "Classic"), cover title, personal message, include photos y/n (or pick photos), include relationship duration.
- **US-E3** PDF has cover, optional dedication page, timeline sections by month, entries with date labels, photo layouts, page numbers, closing page.
- **US-E4** Generated on my device; I can save/share it. Export never includes my partner's personal entries (impossible by design — I can't decrypt them).

### 5.8b Memory film (added after M8, on request)

- **US-F1** I can turn my memories into a short romantic video: same choice of what goes in (My Diary · Our Memories · Our Complete Journey) and period as the book.
- **US-F2** I choose a look ("Warm film": full-screen photos with slow camera moves; "Polaroid": framed photos on a soft backdrop), a shape (9:16 stories, square, 16:9) and a length (~30 s, ~1 min, ~2 min); title, music on/off, days together.
- **US-F3** The film has an opening title, month or year chapters when they fit, photos with date and caption, quotes from entries without photos, and a closing card ("To be continued…", names, days together, number of memories), with soft music composed on the device.
- **US-F4** It's made on my device (web first; phones later), plays in the app and downloads as MP4 (WebM where MP4 can't be encoded). Like the book, it can only contain what I can decrypt.

### 5.9 Settings

Account, devices, diary lock (passphrase/recovery), couple space, notifications, language, export, privacy policy, delete account.

### 5.10 Admin dashboard (internal)

Login with TOTP; users list/search/detail (metadata only); suspend/reactivate/delete; couples metadata; reports queue; overview analytics; storage usage; system health; config/feature flags; audit log. (Detail in DATABASE §3.1.)

## 6. Navigation

- **Mobile tabs:** Home (couple header + today + recent shared) · Diary (Mine/Ours toggle) · **＋** (Create sheet: Personal / Shared) · Memories (timeline) · Profile (settings, export).
- **Web sidebar (≥ 768 px):** Home · My Diary · Our Diary · Memories · Export · Settings. Same app, responsive layout.

## 7. Key user flows

1. **Onboarding:** Welcome → Sign up/Google → Verify email (can continue, blocking only couple actions) → Name & avatar → Create diary passphrase → Save recovery code → "Invite your person" (skip allowed) → Home.
2. **Pairing:** Create space → share link → partner installs/opens → signup → passphrase → "Join Minh's Limy?" Accept → both see couple header.
3. **Capture:** ＋ → Shared → pick photos → write → mood → Post (≤ 3 taps besides typing).
4. **Export:** Profile/Export → type → range → template → customise → Generate (progress) → Preview → Save/Share.

## 8. Design direction (summary — see design tokens in `packages/design`)

- Palette: cream background `#FFF8F1`, warm beige surfaces `#F6EDE3`, blush primary `#F2A7B5`, deep rose accent `#C8566E`, ink `#3B2F2F`, muted `#8C7B75`; dark mode with warm charcoal `#1F1A19`.
- Type: a soft serif for headings (e.g. _Fraunces_ or _Lora_) + a clean sans for UI (_Inter_ / _Be Vietnam Pro_ for Vietnamese diacritics).
- Shape: 20 px radius cards, polaroid-style photo frames with slight rotation in memory views, generous whitespace, one primary action per screen, subtle spring animations, haptics on post/react.
- Avoid: gradients, badges, streak counters, dense dashboards.

## 9. Assumptions & open decisions

| #   | Item                                         | Default decision                                                                                                                         |
| --- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | E2EE vs server-side encryption               | E2EE (ENCRYPTION.md) — **needs founder sign-off**                                                                                        |
| D2  | Separate diary passphrase vs single password | Separate passphrase — **needs founder sign-off**                                                                                         |
| D3  | On leave, who keeps shared entries           | Remaining partner keeps them; leaver can export before leaving                                                                           |
| D4  | Can partner delete the other's shared entry  | No; can hide for self (P2)                                                                                                               |
| D5  | Free storage quota                           | 2 GB/user                                                                                                                                |
| D6  | Languages at launch                          | English + Vietnamese                                                                                                                     |
| D7  | Web app scope at launch                      | Full parity except camera capture                                                                                                        |
| D8  | Deleting an account vs. shared memories      | The leaver's own shared memories and notes are deleted with the account (erasure); the partner keeps theirs — **needs founder sign-off** |
| D9  | Self-service deletion grace period           | None: immediate after password confirmation; admin-scheduled deletions wait 7 days                                                       |

## 10. Out of scope / later (see MARKET_RESEARCH.md for prioritisation)

Widgets, daily questions, love notes, On This Day, milestones & anniversary reminders, mood calendar, time-capsule letters, shared albums, app lock, device-linking QR, video, more PDF templates, printed books, premium plans.
