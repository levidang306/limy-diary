# Limy – Encryption Architecture & Threat Model

Status: **Proposed (v0.1, 2026-11-13)** — must be approved before Milestone 2 (crypto core) starts.

This document picks the encryption model for Limy, explains why, and states exactly what we may and may not claim publicly.

---

## 1. What we are protecting

| Asset                                             | Sensitivity | Who may read it                                    |
| ------------------------------------------------- | ----------- | -------------------------------------------------- |
| Personal diary entries (text, mood, photos)       | Very high   | Owner only                                         |
| Shared entries, comments                          | High        | The two active members of the couple space         |
| Photos (full + thumbnails)                        | Very high   | Same as the entry they belong to                   |
| Relationship start date, couple notes             | Medium      | Couple members                                     |
| Account data (email, display name, avatar)        | Medium      | User; partner (name/avatar); admins (email/status) |
| Metadata (entry dates, counts, sizes, timestamps) | Low–medium  | Server needs it to operate                         |

## 2. Threat model

| #   | Adversary                                            | In scope?                                                                | Goal                                                       |
| --- | ---------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| T1  | Another Limy user / another couple                   | Yes                                                                      | Read or modify data that isn't theirs (IDOR, broken authz) |
| T2  | The partner                                          | Yes                                                                      | Read the other partner's _personal_ diary                  |
| T3  | Limy administrators / support staff                  | Yes                                                                      | Read diary content through the admin dashboard or DB       |
| T4  | Attacker with a database dump or backup              | Yes                                                                      | Read content offline                                       |
| T5  | Attacker with object-storage access (R2 bucket leak) | Yes                                                                      | View photos                                                |
| T6  | Compromised/malicious Limy server operator (active)  | Partially                                                                | Serve malicious code, substitute keys                      |
| T7  | Network attacker                                     | Yes                                                                      | MITM — mitigated by TLS everywhere                         |
| T8  | Stolen unlocked phone                                | Out of scope (OS responsibility); app lock PIN/biometric is a P2 feature |
| T9  | Nation-state / targeted malware on device            | Out of scope                                                             |

## 3. Options compared

|                            | A. Server-side / at-rest (DB & disk encryption) | B. Application-level envelope encryption (server holds keys in KMS) | C. End-to-end encryption (keys only on user devices)                      |
| -------------------------- | ----------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Protects against T1        | No (authz does)                                 | No (authz does)                                                     | Partially (data is unreadable even if authz fails)                        |
| T2 partner                 | No (authz)                                      | No (authz)                                                          | **Yes, cryptographically**                                                |
| T3 admins                  | No                                              | Mostly (admins lack key access, operators don't)                    | **Yes**                                                                   |
| T4 DB dump                 | Only if dump is also encrypted                  | Yes, unless key also leaks                                          | **Yes**                                                                   |
| T5 bucket leak             | Only provider-side                              | Yes                                                                 | **Yes**                                                                   |
| T6 active malicious server | No                                              | No                                                                  | Partially (mobile apps are signed binaries; web is weaker — see §9)       |
| Server-side search         | Yes                                             | Yes (decrypt in memory)                                             | **No** → client-side search                                               |
| Server-side PDF export     | Yes                                             | Yes                                                                 | **No** → client-side PDF generation                                       |
| Account recovery via email | Full                                            | Full                                                                | **Account yes, data only with recovery code or another logged-in device** |
| Push notification previews | Can include content                             | Can include content                                                 | Metadata only ("Minh added a memory")                                     |
| Complexity                 | Low                                             | Medium                                                              | High                                                                      |
| Honest marketing claim     | "Encrypted at rest"                             | "Encrypted; staff can't read it" (weak, trust-based)                | "End-to-end encrypted" (verifiable by design)                             |

### Why retrofitting matters

Migrating from B to C later means every client must download plaintext, re-encrypt and re-upload, and the server held plaintext-capable keys for the whole history. Moving from C to B is easy but never needed. **The cheapest time to choose E2EE is before the first diary entry exists.**

## 4. Decision

**Option C — end-to-end encryption for all diary content (text, mood, comments, photos, couple profile), with libsodium, from the first diary milestone.** Account/auth remains a conventional server-side system (A + TLS) and is _decoupled_ from the encryption keys.

Reasons:

1. Limy's core promise is "a private diary". A partner must not be able to read a personal diary even through a bug — E2EE turns T2 into a cryptographic guarantee instead of an authz rule.
2. Requirements explicitly say admins must not access plaintext, and keys must never be stored in plaintext. Only C satisfies this against operators (T3/T4/T5).
3. Diary data per user is small (thousands of entries, not millions), so client-side search and client-side PDF export are feasible.
4. Retrofitting later is expensive (§3).

Costs we accept: client-side search, client-side PDF export, data loss if a user loses **both** all devices and their recovery code, a one-time "diary passphrase" + recovery code step during onboarding, generic push notifications.

## 5. Key hierarchy

```
Diary passphrase ──Argon2id──► PWK (passphrase wrapping key) ─┐
Recovery code (random 128-bit) ──HKDF──► RWK ─────────────────┼─► wraps ─► UMK (User Master Key, 256-bit random)
Device secure storage (Keychain / Keystore / IndexedDB) ──────┘                │
                                                                               ├─► wraps ─► Identity private key (X25519)
                                                                               ├─► wraps ─► Personal entry DEKs
                                                                               └─► wraps ─► CSK (Couple Space Key) copy for this member

CSK (256-bit random, per couple space, versioned) ─► wraps ─► Shared entry DEKs
                                                  └─► encrypts ─► couple profile (start date, title)

Entry DEK (256-bit random, per entry) ─► encrypts ─► entry payload (text, mood, photo list, dims)
                                      ├─► encrypts ─► comments on that entry
                                      └─► derives (HKDF, per photo id) ─► photo key ─► encrypts photo + thumbnail
```

Primitives (libsodium, one library on all platforms):

- Symmetric AEAD: **XChaCha20-Poly1305** (`crypto_aead_xchacha20poly1305_ietf_*`), random 192-bit nonce per message. Associated data binds ciphertext to its context: `limy:v1:<objectType>:<objectId>:<keyVersion>` so a ciphertext cannot be swapped onto another row.
- Wire format of every sealed blob (implemented in `@limy/crypto`): `suite (1 byte) ‖ nonce (24 bytes) ‖ ciphertext+tag`. No separate nonce column/field is needed.
- Photos & thumbnails: one AEAD message each (same format). Clients compress photos to ≤ 2048 px (~0.4 MB) first; hard ceiling 25 MiB. _M0 spike finding:_ `react-native-libsodium` has no `crypto_secretstream_*`, so streaming was dropped; video (post-MVP) will get a chunked format as a new suite.
- KDF from passphrase: **Argon2id** (`crypto_pwhash`), target ~0.5–1 s on a mid-range Android phone; starting parameters `opslimit=3, memlimit=64 MiB`, stored per user so they can be raised later. Benchmark in M2 spike.
- Key derivation: `crypto_kdf` / HKDF-SHA-256 with explicit context strings.
- Asymmetric: X25519 via `crypto_box_seal` (for future device-to-device and partner re-key flows).
- Implementation: `react-native-libsodium` (native on iOS/Android, wasm on web) behind our own `@limy/crypto` package with test vectors; the API server never imports it except in tests. Note: on web, `crypto_pwhash` (Argon2id) is only available after `loadSumoVersion()` (sumo wasm build, larger bundle) — load it lazily on the unlock screen. Verify against the current README in the M0 spike.
- Every ciphertext carries a `suite` byte (`1` = the above) so we can migrate algorithms.

## 6. Flows

### 6.0 Implementation status (M2, 2026-11-13)

Implemented: onboarding (§6.1) with a passphrase-strength check (≥ 10 chars, ~3 random words, not the email/login password, not a common phrase), recovery-code display + "type group 3" confirmation, unlock on a new device/browser with passphrase or recovery code (§6.2), passphrase change and recovery-code regeneration from Settings → Diary lock, "lock this device", reset when both secrets are lost (§6.4). The X25519 identity keypair is created at onboarding. Device storage: iOS/Android `expo-secure-store` (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`); web IndexedDB, UMK encrypted under a non-extractable AES-GCM key, or memory-only when "Remember on this browser" is unticked. Signing out wipes every stored UMK on the device. On launch the stored UMK is checked by opening the identity key; a stale copy (keys reset elsewhere) is discarded.

Not yet: partner-assisted recovery of shared memories (M5), UMK rotation, device-to-device linking.

### 6.1 Onboarding (new account)

1. User signs up/logs in normally (email+password or Google). Auth never sees encryption material.
2. Device generates UMK, X25519 identity keypair.
3. User chooses a **diary passphrase** (min. 10 chars, strength meter, must differ from login password — we warn, cannot enforce for Google users). Device derives PWK with Argon2id + random salt.
4. Device generates a **recovery code** (128-bit, shown as 8 groups of base32, e.g. `LIMY-7Q4K-...`), user must confirm they saved it (copy / save to Files / print).
5. Upload: `umk_wrapped_by_passphrase`, `kdf_params`, `umk_wrapped_by_recovery`, `public_key`, `private_key_wrapped_by_umk`. Server stores only wrapped blobs.
6. UMK is cached on the device: iOS Keychain (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`), Android Keystore-backed encrypted storage, web: non-extractable `CryptoKey` wrapping key in IndexedDB (web session can be set to "don't remember on this browser").

> Why a separate passphrase instead of the login password? (a) Google users have no password; (b) if the login password also derived the key, the server would see it at login and could derive the key — making E2EE a lie unless we implement OPAQUE/SRP-style auth. A separate passphrase keeps auth simple and E2EE honest. See §10 for the "single password" alternative.

### 6.2 New device / web login

Log in → server returns wrapped blobs → user enters diary passphrase (or recovery code) → UMK unwrapped locally. Failed passphrase attempts are rate-limited server-side on the blob download endpoint (offline brute force by an attacker _with the DB_ is bounded only by Argon2id cost + passphrase strength — documented honestly).

### 6.3 Forgot login password

Standard email reset restores **account access**. Data remains readable because UMK is not tied to the login password.

### 6.4 Forgot diary passphrase

Use recovery code, or unlock from any still-logged-in device, then set a new passphrase (re-wrap UMK; no content re-encryption needed). If the user has neither: the account can be reset and **personal content is permanently lost**. Shared memories can be recovered with the partner's help: after the reset, the partner's device re-wraps the CSK for the user's new key (works like a fresh invite, so the partner has to confirm it). The UI says this plainly at onboarding and before reset.

### 6.5 Creating and joining a couple space (key exchange)

1. Creator's device generates CSK, wraps it with own UMK → uploaded as the creator's member key.
2. Creating an invite: device generates a random **invite secret** (≥ 96 bits for links, 64 bits + Argon2id for the typed code variant), derives IWK = Argon2id(secret, salt) and uploads `csk_wrapped_by_invite`. The server gets only a lookup id.
   - Link: `https://limy.app/join/<inviteId>#<secret>` — the `#fragment` is never sent to the server.
   - Code: `ABCD-EFGH-JKLM-NPQR` → first 4 chars = lookup id, remaining 12 = secret.
3. Partner opens link → sees inviter's name/avatar (plaintext profile) → **Accept** or **Decline**.
4. On accept: partner's device unwraps CSK with the secret, re-wraps it with their own UMK, uploads member key; server deletes the invite blob. Invites expire after 7 days and are single-use.
5. Trust: the secret travels out-of-band (the couple shares it via their own chat), so a malicious server cannot substitute the CSK without knowing the secret. Optional later: "verify safety code" screen comparing a fingerprint of CSK on both phones.

#### Implemented in M5 (differences from the plan above)

- One code format for both link and typing: `LLLL-SSSS-SSSS-SSSS` (Crockford base32). `LLLL` = lookup id (server-visible); the 60-bit secret goes through Argon2id (3 × 64 MiB) with a per-invite salt to the invite key. Links are `/join#code=…` (fragment, never sent to a server).
- Accept and decline require a **proof** = BLAKE2b(invite key, "invite-proof:v1"); the server stores SHA-256(proof) only. Someone who guesses a lookup id can't join or cancel the invite; 5 wrong proofs revoke it.
- The client chooses the space id up front, so each member's CSK wrap is bound to `csk/<spaceId>:<userId>/<version>` from the first request.
- Leaving erases the leaver's wrap immediately; the remaining member's app rotates to a new CSK automatically (re-sealing the profile) before any new invite can be made. Shared entries are re-wrapped as part of rotation from M6 on.
- Partner-assisted recovery (§6.4) is live: after a diary reset the member's wrap is cleared (`NEEDS_RESHARE`); the partner's app offers to seal the CSK to the member's new identity key, showing a 12-digit safety code both can compare to rule out a substituted key.

### 6.6 Writing entries

_Implemented in M3 (personal):_ the client generates the entry id (UUIDv7) first, so the ciphertext's associated data binds it: payload `{v:1, title?, body, mood?}` is sealed with a fresh DEK under context `entry/<id>/1`; the DEK is wrapped with the UMK under `entry-dek/<id>/<umkVersion>`. Edits re-seal with the same DEK and a fresh nonce. Unsent edits are autosaved on the device sealed with the UMK (`local-draft/<id>`) — never plaintext — and wiped on sign-out or diary reset.

_Implemented in M6 (shared):_ a shared entry's DEK is wrapped with the CSK under `entry-dek-shared/<id>/<cskVersion>`; the payload is sealed exactly like a personal one, so sharing never touches content or photos. Comments are `{v:1, text}` sealed with the entry's DEK under `comment/<commentId>/1` (a comment can't be moved to another entry: other entries have other DEKs). Reactions are plaintext kinds (heart, hug, …) — the server learns that a reaction happened and which, not anything about the content. Share/unshare re-wraps the DEK (CSK ↔ UMK) and bumps the revision; unshare also deletes reactions and comments.

- Personal: new DEK → encrypt payload → wrap DEK with UMK.
- Shared: new DEK → encrypt payload → wrap DEK with CSK.
- **Share a personal entry with partner** (explicit, confirmed action by the owner only): re-wrap the entry DEK with CSK and set scope = SHARED. Content is not re-encrypted; photos keys derive from DEK so they follow. "Unshare" re-wraps with UMK, but the UI warns the partner may already have seen or saved it.

### 6.7 Leaving a couple space

Leaving deletes the leaver's member key and membership server-side. Cryptographically we **cannot** revoke what the leaver already decrypted or cached; we state this. The remaining member's device rotates CSK on next open (new CSK v2, re-wrap all shared DEKs — cheap, DEKs are small) so any future entries are unreadable to the leaver even with a stale CSK.

_Implemented in M6:_ the app fetches `GET /couples/current/entry-keys`, unwraps each DEK with the old CSK and re-wraps it with the new one; the server accepts the rotation only if the re-wraps cover **every** shared entry of the space (drafts and Recently deleted included), so no entry is stranded under a retired key. After rotation the old CSK opens nothing the server serves.

### 6.7b Photos (implemented in M4)

The app resizes each photo (≤ 2048 px; thumbnail ≤ 480 px) and re-encodes it as JPEG, which drops EXIF (GPS location, device serials). The photo key is `BLAKE2b(entry DEK, "limy:kdf:photo:<photoId>")`; full image and thumbnail are each one sealed blob with associated data `photo/<id>/1` and `thumb/<id>/1`, so they can't be swapped. The ciphertext goes straight from the device to the bucket through a size-locked presigned PUT; the API never handles photo bytes. Dimensions and captions live inside the encrypted entry payload. The server sees only sizes and counts.

### 6.8 Search

_Implemented in M3:_ the first search downloads and decrypts all personal entries into memory for the session and matches accent- and case-insensitively (“da lat” finds “Đà Lạt”). No index is persisted yet; an encrypted on-device index is a later optimisation if diaries grow large.

Client-side only. Decrypted entries are indexed locally (MiniSearch) and the index is stored encrypted with a key derived from UMK. Server can filter only by plaintext metadata (date, scope, author).

### 6.9 PDF export

Generated on the device from decrypted content (`@limy/pdf` templates). The server never receives the PDF unless a future "print my book" feature explicitly asks the user to upload it, with consent text.

_Implemented in M8:_ the app fetches the entries in scope through the normal API, decrypts them and their photos locally (photos one at a time, straight into the PDF) and saves or shares the file. A book can only contain what the exporting device can decrypt — your personal entries and the couple's shared ones — so a partner's personal entries can't be included by construction. The PDF itself is **not** encrypted; the app says so, keeps no copy (web: an in-memory Blob; phones: a cache file deleted when leaving the Export screen) and puts no names in its metadata (title and creator only).

### 6.9b Memory films

Made like the PDF book: the app decrypts the memories and photos in scope on the device and renders, scores and encodes the video in the browser (WebCodecs). Nothing is uploaded; the video is held in memory as a `blob:` URL that is released when you leave the screen. The downloaded video is **not** encrypted, which the app says.

### 6.10 Key rotation

- UMK: rotation = generate new UMK, re-wrap all personal DEKs, identity key, member key. Offered on "I think my passphrase/recovery code leaked". Rare, client-driven, resumable.
- CSK: rotated on membership change (§6.7) or on demand.
- Passphrase change: re-wrap UMK only.
- Recovery code regeneration: new code, re-wrap UMK, old blob deleted.

## 7. What stays plaintext (metadata we knowingly expose to the server)

- Account: email, display name, avatar image (needed for invites & push text), auth provider.
- Entry: id, author, scope (personal/shared), couple space id, **entry date** (`occurred_on`, day precision — needed for timeline pagination), created/updated timestamps, draft/published, number and byte size of photos, reactions (emoji enum).
- Couple: membership, join dates, invite state.
- Storage usage, device/platform, app version.

Everything else — text, mood, titles, comments, photos, photo dimensions, captions, relationship start date — is ciphertext. A future hardening option is to encrypt `occurred_on` and paginate by an opaque cursor.

## 8. What admins can see

Admins see only §7 metadata through the admin API. There is no admin endpoint that returns ciphertext blobs, and even if there were, it would be useless without user keys. This is enforced, not just intended (M9): admin responses are serialised through contract schemas, a contract test rejects content- or key-like field names in them, and an e2e test plants recognisable ciphertext, wrapped keys and storage object keys and checks that no admin endpoint returns them. Couple spaces are shown as membership and counts; their encrypted profile (name, start date) is never sent. Abuse reports can contain content only if the **reporter** voluntarily attaches decrypted text/photos (explicit consent screen).

## 9. Honest limitations & claims policy

We **may** say: "Your diary entries and photos are end-to-end encrypted. Only you — and for shared memories, your partner — can read them. Limy staff cannot read them."

We **must** also disclose:

- Some metadata (dates, counts, sizes, who-shared-with-whom) is visible to the server (§7).
- **Web app:** the browser downloads Limy's JavaScript from our server each visit; a compromised server could ship malicious code. Native apps are signed and reviewed by app stores, which is stronger. Mitigations: strict CSP, no third-party scripts on app pages, Subresource Integrity, reproducible builds (later).
- If you lose your diary passphrase, recovery code **and** all logged-in devices, your diary cannot be recovered by anyone.
- What your partner has already seen cannot be "un-seen".
- An exported PDF memory book or memory film is an ordinary, unencrypted file once you save or share it.

We **must not** claim: "zero-knowledge" (we know metadata), "military-grade", or E2EE for anything listed in §7.

## 10. Alternatives considered and rejected (for now)

| Alternative                                                                               | Why not now                                                                                                                                         | Revisit when                                                                        |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Single password (Bitwarden-style: derive auth hash + key from login password client-side) | One less secret for email users, but Google users still need a passphrase, password reset then destroys data access, and it couples auth to crypto. | If onboarding analytics show passphrase step causes big drop-off.                   |
| OPAQUE / SRP password auth                                                                | Correct but immature libraries on RN, high complexity.                                                                                              | Same as above.                                                                      |
| Server-held escrow key for recovery                                                       | Breaks the E2EE claim.                                                                                                                              | Never (could be an _opt-in_ "Limy can recover my diary" mode with clear labelling). |
| Device-linking via QR (old device approves new device)                                    | Nice UX, more code.                                                                                                                                 | P2 — after MVP.                                                                     |
| MLS / Signal-style ratcheting                                                             | Overkill for a 2-person, mostly-async diary.                                                                                                        | Not planned.                                                                        |

## 11. Testing requirements (gate for M2)

- Known-answer test vectors in `@limy/crypto` run identically on Node (CI), iOS, Android and web.
- Argon2id benchmark on a low-end Android device (target < 1.5 s, no OOM).
- Tamper tests: modified ciphertext, swapped associated data, wrong key version → decryption must fail closed.
- Property: server-side code paths never log request bodies of encrypted endpoints (lint rule + log redaction test).
- External review of this document and `@limy/crypto` before public launch (budget item, see ROADMAP).

## 12. M0 spike results (2026-11-13)

| Check                                                           | Node 24 (CI baseline, wasm) | Web (Chrome, Mac, sumo wasm) | iOS native | Android native |
| --------------------------------------------------------------- | --------------------------- | ---------------------------- | ---------- | -------------- |
| Known-answer vectors (IETF XChaCha20-Poly1305 + frozen suite 1) | ✅ all pass                 | ✅ all pass                  | ⏳ not run | ⏳ not run     |
| Argon2id 2 × 64 MiB                                             | 82 ms                       | 67 ms                        | ⏳         | ⏳             |
| Argon2id 3 × 64 MiB (current default)                           | 124 ms                      | 99 ms                        | ⏳         | ⏳             |
| Argon2id 3 × 128 MiB                                            | 248 ms                      | 218 ms                       | ⏳         | ⏳             |
| libsodium load time                                             | –                           | 457 ms (sumo wasm, lazy)     | –          | –              |

Findings:

- `react-native-libsodium` 1.7 lacks `from_string`, `memzero`, `*_ABYTES` and `crypto_secretstream_*`. `@limy/crypto` now depends only on the common subset (`Sodium` interface, type-checked against both libraries) and ships its own strict UTF-8 codec. Photos use single-message AEAD (§5).
- The native rows need a development build on real devices. The dev machine has no Xcode/Android SDK, so this is the one open M0 exit criterion: build with EAS (`eas build --profile development`) or on a machine with Xcode, open **Profile → Crypto lab**, and record the numbers here — including a low-end Android phone (target < 1.5 s at the chosen cost, no OOM).
- Desktop numbers suggest headroom: if mid-range phones land under ~400 ms at 3 × 64 MiB, raise the default to 3 × 128 MiB.
