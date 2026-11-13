# @limy/app

Limy's user app for iOS, Android and web — one Expo (SDK 58) codebase with Expo Router.

- `src/app/(tabs)/_layout.tsx` — native tab bar (iOS/Android); `_layout.web.tsx` — sidebar on wide screens, bottom bar on phones.
- `src/theme` — wraps `@limy/design` tokens; fonts are Fraunces (headings) and Be Vietnam Pro (UI).
- `src/lib/sodium*.ts` — loads libsodium per platform (native JSI vs. lazily loaded sumo wasm on web).
- `src/app/lab/crypto.tsx` — dev-only Crypto lab (test vectors + Argon2id benchmark on the device).

Needs a development build on iOS/Android because of `react-native-libsodium`. See the root README for commands.
