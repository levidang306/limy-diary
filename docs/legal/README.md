# Legal texts

The privacy policy and terms people see live in the app: [`apps/app/src/legal/content.ts`](../../apps/app/src/legal/content.ts) (Settings → Privacy policy / Terms of use, and linked from sign-up). They were written in M10 to match what the code does (ENCRYPTION.md, SECURITY.md) and are **drafts until reviewed by a lawyer**.

Before the public launch:

- [ ] Name the operating company, its address and (if required) an EU/UK representative.
- [ ] Name the server host and email provider in “Who helps us run Limy”; add any new processor (e.g. Sentry if crash reporting is added).
- [ ] Decide the governing law / jurisdiction clause for the terms.
- [ ] Confirm the minimum age (16) for every launch country (Vietnam: Decree 13/2023 on personal data).
- [ ] Set up the `privacy@` and `hello@` mailboxes.
- [ ] Founder sign-off on PRD D8 (shared memories on account deletion) — the policy describes the current behaviour.
- [ ] Publish the same texts on the website (store listings need a public privacy-policy URL).

When the code changes what is collected or shared, update `content.ts` and its date in the same pull request.
