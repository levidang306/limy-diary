import type { OutgoingMail } from './mail.service.js';

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/** Minimal, warm, table-free HTML that renders acceptably in every mail client. */
function layout(
  lang: Lang,
  title: string,
  paragraphs: string[],
  button: { label: string; url: string },
  footer: string,
): string {
  return `<!doctype html><html lang="${lang}"><body style="margin:0;background:#FFF8F1;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#3B2F2F">
<div style="max-width:480px;margin:0 auto;padding:40px 24px">
<p style="font-family:Georgia,serif;font-size:22px;margin:0 0 24px">Limy</p>
<h1 style="font-family:Georgia,serif;font-size:24px;font-weight:600;margin:0 0 16px">${escape(title)}</h1>
${paragraphs.map((p) => `<p style="font-size:16px;line-height:1.5;margin:0 0 16px">${escape(p)}</p>`).join('')}
<p style="margin:28px 0"><a href="${escape(button.url)}" style="background:#C8566E;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600;display:inline-block">${escape(button.label)}</a></p>
<p style="font-size:13px;line-height:1.5;color:#8C7B75;margin:0">${escape(footer)}</p>
</div></body></html>`;
}

export type Lang = 'en' | 'vi';
export const mailLang = (locale: string | null | undefined): Lang =>
  locale === 'vi' ? 'vi' : 'en';

interface MailCopy {
  subject: string;
  title: string;
  paragraphs: string[];
  button: string;
  footer: string;
}

function build(
  to: string,
  lang: Lang,
  c: MailCopy,
  url: string,
  withUrlInText = true,
): OutgoingMail {
  return {
    to,
    subject: c.subject,
    text: `${c.paragraphs.join('\n\n')}${withUrlInText ? `\n\n${url}` : ''}\n\n${c.footer}`,
    html: layout(lang, c.title, c.paragraphs, { label: c.button, url }, c.footer),
  };
}

export function verifyEmailMail(
  to: string,
  name: string,
  url: string,
  lang: Lang = 'en',
): OutgoingMail {
  const copy: Record<Lang, MailCopy> = {
    en: {
      subject: 'Confirm your email for Limy',
      title: 'Confirm your email',
      paragraphs: [
        `Hi ${name},`,
        'Tap the button below to confirm this is your email address. The link works for 24 hours.',
      ],
      button: 'Confirm email',
      footer: "If you didn't create a Limy account, you can ignore this email.",
    },
    vi: {
      subject: 'Xác nhận email của bạn cho Limy',
      title: 'Xác nhận email',
      paragraphs: [
        `Chào ${name},`,
        'Bạn bấm nút bên dưới để xác nhận đây là email của bạn nhé. Đường dẫn có hiệu lực trong 24 giờ.',
      ],
      button: 'Xác nhận email',
      footer: 'Nếu bạn không tạo tài khoản Limy, bạn có thể bỏ qua email này.',
    },
  };
  return build(to, lang, copy[lang], url);
}

export function resetPasswordMail(
  to: string,
  name: string,
  url: string,
  lang: Lang = 'en',
): OutgoingMail {
  const copy: Record<Lang, MailCopy> = {
    en: {
      subject: 'Reset your Limy password',
      title: 'Reset your password',
      paragraphs: [
        `Hi ${name},`,
        'Someone asked to reset the password for your Limy account. The link works for 30 minutes and can be used once.',
        'Resetting your login password does not change your diary passphrase — your diary stays locked with it.',
      ],
      button: 'Choose a new password',
      footer: "If you didn't ask for this, ignore this email — your password won't change.",
    },
    vi: {
      subject: 'Đặt lại mật khẩu Limy',
      title: 'Đặt lại mật khẩu',
      paragraphs: [
        `Chào ${name},`,
        'Có người vừa yêu cầu đặt lại mật khẩu cho tài khoản Limy của bạn. Đường dẫn có hiệu lực trong 30 phút và chỉ dùng được một lần.',
        'Đặt lại mật khẩu đăng nhập không thay đổi mật khẩu nhật ký — nhật ký của bạn vẫn được khóa bằng mật khẩu đó.',
      ],
      button: 'Chọn mật khẩu mới',
      footer: 'Nếu bạn không yêu cầu, hãy bỏ qua email này — mật khẩu của bạn sẽ không đổi.',
    },
  };
  return build(to, lang, copy[lang], url);
}

export function accountDeletedMail(
  to: string,
  name: string,
  appUrl: string,
  lang: Lang = 'en',
): OutgoingMail {
  const copy: Record<Lang, MailCopy> = {
    en: {
      subject: 'Your Limy account is deleted',
      title: 'Your Limy account is deleted',
      paragraphs: [
        `Hi ${name},`,
        'Your Limy account has been deleted, together with your diary, your photos and the memories and notes you wrote. This can’t be undone.',
        'If you were in a couple space, your partner keeps the memories they wrote; yours are gone for them too.',
        'Thank you for writing your story with Limy.',
      ],
      button: 'Visit Limy',
      footer: 'If you didn’t ask for this, reply to this email right away.',
    },
    vi: {
      subject: 'Tài khoản Limy của bạn đã được xóa',
      title: 'Tài khoản Limy của bạn đã được xóa',
      paragraphs: [
        `Chào ${name},`,
        'Tài khoản Limy của bạn đã được xóa, cùng với nhật ký, ảnh, những kỷ niệm và lời nhắn bạn đã viết. Việc này không thể hoàn tác.',
        'Nếu bạn ở trong một không gian đôi, người ấy vẫn giữ những kỷ niệm do họ viết; những gì bạn viết cũng không còn với họ nữa.',
        'Cảm ơn bạn đã viết câu chuyện của mình cùng Limy.',
      ],
      button: 'Ghé Limy',
      footer: 'Nếu bạn không yêu cầu việc này, hãy trả lời email này ngay nhé.',
    },
  };
  return build(to, lang, copy[lang], appUrl, false);
}
