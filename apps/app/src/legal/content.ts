/**
 * Privacy policy and terms shown in the app (Settings, sign-up). Written to match what the code
 * actually does — docs/ENCRYPTION.md, docs/SECURITY.md. Before the public launch they need a legal
 * review and the operating company's name and address (docs/legal/README.md).
 */
export interface LegalDoc {
  title: string;
  updated: string;
  intro: string;
  sections: { heading: string; paragraphs: string[] }[];
}

export const PRIVACY: LegalDoc = {
  title: 'Privacy policy',
  updated: '19 November 2026',
  intro:
    'Limy is a diary for two. It is built so that what you write and the photos you add can only be read on your devices — and your partner’s, for what you share. This page explains what we can and can’t see, and what happens to your data.',
  sections: [
    {
      heading: 'The short version',
      paragraphs: [
        'Your diary entries, photos, notes on shared memories and your couple’s details (like the day you met) are encrypted on your device before they leave it. The keys are protected by your diary passphrase, which we never receive. We store only locked data that we cannot open.',
        'To run the service we do see some information that isn’t encrypted: your email address and name, when you use the app, the dates your memories are about, how many entries and photos you have and how large they are, and who you are paired with.',
        'We don’t sell your data, show ads, or use your diary to train anything. We couldn’t read it if we wanted to.',
      ],
    },
    {
      heading: 'What we store',
      paragraphs: [
        'Account: your email address, display name, language and time zone, a one-way hash of your password (never the password itself), and whether you signed in with Google.',
        'Diary (encrypted): entries, drafts, photos and thumbnails, notes on shared memories, your couple’s profile, and the wrapped keys that open them. All of it is unreadable without keys that only your devices hold.',
        'Diary metadata (not encrypted): the day each entry is about, when it was created or changed, whether it is personal, shared or a draft, how many photos it has and how large they are, and reactions on shared memories (which emoji, by whom). We use these to sort your timeline and to keep the service working.',
        'Couple space: who is in it, when you joined or left, and invite records.',
        'Devices and sessions: the kind of device (iPhone, Android, web), the name you gave it, when it was last used, and for phones a push-notification token.',
        'Security logs: your IP address and request details are processed to block abuse and investigate problems, and kept only briefly in server logs. Request contents for your diary are never logged.',
      ],
    },
    {
      heading: 'What we can’t see',
      paragraphs: [
        'The words, photos and notes in your diary, the name and start date of your couple space, your diary passphrase and your recovery code. Limy staff can’t read them, and neither could anyone who broke into our servers.',
        'This also means we can’t recover your diary if you lose both your passphrase and your recovery code.',
      ],
    },
    {
      heading: 'Things you choose to send us',
      paragraphs: [
        'If you use “Report a problem”, what you write is sent to the Limy team as plain text so we can read and act on it, together with your account and, for a report about your partner, which account it concerns. Your partner isn’t told. Nothing from your diary is attached.',
        'Memory books (PDF) and memory films are made on your device. The files you save are not encrypted — keep them somewhere private.',
      ],
    },
    {
      heading: 'Who helps us run Limy',
      paragraphs: [
        'We use a small number of service providers, only for what they do for us: our server host (API and database), Cloudflare (network, website hosting and encrypted photo storage), an email provider (account emails), Expo, Apple and Google (push notifications, which never contain your diary text), and Google if you choose Google sign-in.',
        'When you choose a password we check it against known breached passwords using Have I Been Pwned’s privacy-preserving method: only the first five characters of a hash of the password leave our server.',
      ],
    },
    {
      heading: 'How long we keep things',
      paragraphs: [
        'Your data stays while your account exists. Entries you delete go to Recently deleted and are removed for good after 30 days, or straight away if you choose “Delete forever”.',
        'When you delete your account in Settings, it is deleted right away: your diary, photos, the memories and notes you wrote, your devices and keys. Your partner keeps the memories they wrote. Encrypted database backups may hold a copy for up to 30 more days before they expire.',
        'If an account is closed by our team (for example at your request by email), it is locked at once and deleted after 7 days.',
      ],
    },
    {
      heading: 'Your rights',
      paragraphs: [
        'You can see and change your name and email, export your diary as a memory book, sign out other devices, and delete your account at any time in Settings.',
        'You can also ask us for a copy of the account information we hold, or to correct or delete it, by writing to privacy@limy.app. Depending on where you live you may also have the right to complain to a data protection authority.',
      ],
    },
    {
      heading: 'Age',
      paragraphs: ['Limy is for people aged 16 and over.'],
    },
    {
      heading: 'Changes and contact',
      paragraphs: [
        'If we change this policy in a way that matters, we’ll tell you in the app before it takes effect. Questions: privacy@limy.app.',
      ],
    },
  ],
};

export const TERMS: LegalDoc = {
  title: 'Terms of use',
  updated: '19 November 2026',
  intro:
    'These terms are the agreement between you and Limy when you use the app. We’ve kept them short and plain.',
  sections: [
    {
      heading: 'Your account',
      paragraphs: [
        'You need to be 16 or older. Keep your password, diary passphrase and recovery code safe: because your diary is end-to-end encrypted, we can’t reset your passphrase or recover your diary without them.',
        'One person per account. You’re responsible for what happens under your account.',
      ],
    },
    {
      heading: 'Your diary is yours',
      paragraphs: [
        'You own what you write and the photos you add. You give us only the permission we need to store and deliver your encrypted data to your devices and your partner’s, for what you share.',
        'Memories you share are visible to your partner while you are in a couple space together. Either of you can leave at any time; leaving or deleting your account removes your access straight away. What your partner already saw or saved can’t be taken back.',
      ],
    },
    {
      heading: 'Using Limy fairly',
      paragraphs: [
        'Don’t use Limy to harm, threaten or stalk anyone, to break the law, or to attack or overload the service. Don’t try to access accounts or data that aren’t yours.',
        'We can suspend or close accounts that break these terms. Because we can’t read diaries, we act on reports, on what we can see as metadata, and on legal requests.',
      ],
    },
    {
      heading: 'The service',
      paragraphs: [
        'Limy is in beta. We work hard to keep it running and your data safe, but it is provided as it is, and features may change. Make a memory book from time to time if your diary matters to you.',
        'You can stop using Limy and delete your account whenever you like. If we ever shut Limy down, we’ll give you at least 30 days’ notice to export your memories.',
      ],
    },
    {
      heading: 'Responsibility',
      paragraphs: [
        'To the extent the law allows, Limy isn’t liable for indirect losses, or for data you can no longer decrypt because the passphrase and recovery code were lost. Nothing in these terms limits rights you have under consumer law.',
      ],
    },
    {
      heading: 'Changes and contact',
      paragraphs: [
        'If we change these terms in a way that matters, we’ll tell you in the app first. Questions: hello@limy.app.',
      ],
    },
  ],
};
