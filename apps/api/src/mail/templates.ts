import type { OutgoingMail } from './mail.service.js';

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/** Minimal, warm, table-free HTML that renders acceptably in every mail client. */
function layout(
  title: string,
  paragraphs: string[],
  button: { label: string; url: string },
  footer: string,
): string {
  return `<!doctype html><html><body style="margin:0;background:#FFF8F1;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#3B2F2F">
<div style="max-width:480px;margin:0 auto;padding:40px 24px">
<p style="font-family:Georgia,serif;font-size:22px;margin:0 0 24px">Limy</p>
<h1 style="font-family:Georgia,serif;font-size:24px;font-weight:600;margin:0 0 16px">${escape(title)}</h1>
${paragraphs.map((p) => `<p style="font-size:16px;line-height:1.5;margin:0 0 16px">${escape(p)}</p>`).join('')}
<p style="margin:28px 0"><a href="${escape(button.url)}" style="background:#C8566E;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600;display:inline-block">${escape(button.label)}</a></p>
<p style="font-size:13px;line-height:1.5;color:#8C7B75;margin:0">${escape(footer)}</p>
</div></body></html>`;
}

export function verifyEmailMail(to: string, name: string, url: string): OutgoingMail {
  const title = 'Confirm your email';
  const paras = [
    `Hi ${name},`,
    'Tap the button below to confirm this is your email address. The link works for 24 hours.',
  ];
  const footer = "If you didn't create a Limy account, you can ignore this email.";
  return {
    to,
    subject: 'Confirm your email for Limy',
    text: `${paras.join('\n\n')}\n\n${url}\n\n${footer}`,
    html: layout(title, paras, { label: 'Confirm email', url }, footer),
  };
}

export function resetPasswordMail(to: string, name: string, url: string): OutgoingMail {
  const title = 'Reset your password';
  const paras = [
    `Hi ${name},`,
    'Someone asked to reset the password for your Limy account. The link works for 30 minutes and can be used once.',
    'Resetting your login password does not change your diary passphrase — your diary stays locked with it.',
  ];
  const footer = "If you didn't ask for this, ignore this email — your password won't change.";
  return {
    to,
    subject: 'Reset your Limy password',
    text: `${paras.join('\n\n')}\n\n${url}\n\n${footer}`,
    html: layout(title, paras, { label: 'Choose a new password', url }, footer),
  };
}

export function accountDeletedMail(to: string, name: string, appUrl: string): OutgoingMail {
  const title = 'Your Limy account is deleted';
  const paras = [
    `Hi ${name},`,
    'Your Limy account has been deleted, together with your diary, your photos and the memories and notes you wrote. This can’t be undone.',
    'If you were in a couple space, your partner keeps the memories they wrote; yours are gone for them too.',
    'Thank you for writing your story with Limy.',
  ];
  const footer = 'If you didn’t ask for this, reply to this email right away.';
  return {
    to,
    subject: 'Your Limy account is deleted',
    text: `${paras.join('\n\n')}\n\n${footer}`,
    html: layout(title, paras, { label: 'Visit Limy', url: appUrl }, footer),
  };
}
