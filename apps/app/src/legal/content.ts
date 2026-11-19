/**
 * Privacy policy and terms shown in the app (Settings, sign-up). Written to match what the code
 * actually does — docs/ENCRYPTION.md, docs/SECURITY.md. Before the public launch they need a legal
 * review and the operating company's name and address (docs/legal/README.md).
 *
 * Kept as whole documents per language (not in the i18n dictionary). The Vietnamese versions
 * (`*_VI`) translate the English ones claim for claim — change both together.
 */
import type { Locale } from '@/i18n';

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

export const PRIVACY_VI: LegalDoc = {
  title: 'Chính sách quyền riêng tư',
  updated: 'ngày 19 tháng 11 năm 2026',
  intro:
    'Limy là cuốn nhật ký cho hai người. Ứng dụng được xây dựng để những gì bạn viết và những bức ảnh bạn thêm vào chỉ có thể đọc được trên thiết bị của bạn — và trên thiết bị của người ấy, với những gì bạn chia sẻ. Trang này giải thích những gì chúng mình thấy được và không thấy được, và điều gì xảy ra với dữ liệu của bạn.',
  sections: [
    {
      heading: 'Tóm tắt ngắn gọn',
      paragraphs: [
        'Các trang nhật ký, ảnh, lời nhắn trên kỷ niệm chung và thông tin của hai bạn (như ngày hai bạn gặp nhau) đều được mã hóa ngay trên thiết bị của bạn trước khi rời khỏi thiết bị. Các khóa được bảo vệ bằng mật khẩu nhật ký của bạn — thứ mà chúng mình không bao giờ nhận được. Chúng mình chỉ lưu dữ liệu đã khóa mà chúng mình không thể mở.',
        'Để vận hành dịch vụ, chúng mình có thấy một số thông tin không được mã hóa: địa chỉ email và tên của bạn, thời điểm bạn dùng ứng dụng, ngày mà các kỷ niệm nói đến, số lượng trang nhật ký và ảnh bạn có cùng dung lượng của chúng, và bạn đang ghép đôi với ai.',
        'Chúng mình không bán dữ liệu của bạn, không hiển thị quảng cáo, và không dùng nhật ký của bạn để huấn luyện bất cứ thứ gì. Mà dù có muốn, chúng mình cũng không đọc được.',
      ],
    },
    {
      heading: 'Những gì chúng mình lưu trữ',
      paragraphs: [
        'Tài khoản: địa chỉ email, tên hiển thị, ngôn ngữ và múi giờ của bạn, một mã băm một chiều của mật khẩu (không bao giờ là bản thân mật khẩu), và việc bạn có đăng nhập bằng Google hay không.',
        'Nhật ký (đã mã hóa): các trang nhật ký, bản nháp, ảnh và ảnh thu nhỏ, lời nhắn trên kỷ niệm chung, hồ sơ của hai bạn, và các khóa đã được bọc dùng để mở chúng. Tất cả đều không thể đọc được nếu không có các khóa mà chỉ thiết bị của bạn nắm giữ.',
        'Siêu dữ liệu của nhật ký (không mã hóa): ngày mà mỗi trang nhật ký nói đến, thời điểm trang được tạo hoặc chỉnh sửa, trang đó là riêng tư, được chia sẻ hay là bản nháp, có bao nhiêu ảnh và dung lượng bao nhiêu, cùng các cảm xúc trên kỷ niệm chung (emoji nào, của ai). Chúng mình dùng những thông tin này để sắp xếp dòng thời gian của bạn và giữ cho dịch vụ hoạt động.',
        'Không gian đôi: những ai ở trong đó, thời điểm bạn tham gia hoặc rời đi, và thông tin về các lời mời.',
        'Thiết bị và phiên đăng nhập: loại thiết bị (iPhone, Android, web), tên bạn đặt cho thiết bị, lần dùng gần nhất, và với điện thoại là một mã dùng để gửi thông báo đẩy.',
        'Nhật ký bảo mật: địa chỉ IP và thông tin về các yêu cầu của bạn được xử lý để ngăn chặn lạm dụng và điều tra sự cố, và chỉ được giữ trong thời gian ngắn trong nhật ký máy chủ. Nội dung các yêu cầu liên quan đến nhật ký của bạn không bao giờ được ghi lại.',
      ],
    },
    {
      heading: 'Những gì chúng mình không thấy được',
      paragraphs: [
        'Chữ, ảnh và lời nhắn trong nhật ký của bạn, tên và ngày bắt đầu của không gian đôi, mật khẩu nhật ký và mã khôi phục của bạn. Nhân viên Limy không đọc được chúng, và kể cả ai đó đột nhập vào máy chủ của chúng mình cũng vậy.',
        'Điều này cũng có nghĩa là chúng mình không thể khôi phục nhật ký nếu bạn mất cả mật khẩu nhật ký lẫn mã khôi phục.',
      ],
    },
    {
      heading: 'Những gì bạn chủ động gửi cho chúng mình',
      paragraphs: [
        'Nếu bạn dùng “Báo cáo sự cố”, những gì bạn viết sẽ được gửi đến đội ngũ Limy dưới dạng văn bản thường để chúng mình đọc và xử lý, kèm theo tài khoản của bạn và, với báo cáo về người ấy, tài khoản mà báo cáo liên quan đến. Người ấy không được báo. Không có gì từ nhật ký của bạn được đính kèm.',
        'Sách kỷ niệm (PDF) và phim kỷ niệm được tạo ngay trên thiết bị của bạn. Các tệp bạn lưu lại không được mã hóa — hãy cất chúng ở nơi riêng tư.',
      ],
    },
    {
      heading: 'Những ai giúp chúng mình vận hành Limy',
      paragraphs: [
        'Chúng mình dùng một số ít nhà cung cấp dịch vụ, chỉ cho đúng phần việc họ làm giúp: nhà cung cấp máy chủ (API và cơ sở dữ liệu), Cloudflare (mạng, lưu trữ trang web và lưu trữ ảnh đã mã hóa), một nhà cung cấp email (email về tài khoản), Expo, Apple và Google (thông báo đẩy, không bao giờ chứa nội dung nhật ký của bạn), và Google nếu bạn chọn đăng nhập bằng Google.',
        'Khi bạn chọn mật khẩu, chúng mình kiểm tra xem nó có nằm trong danh sách mật khẩu từng bị lộ hay không bằng phương pháp bảo vệ quyền riêng tư của Have I Been Pwned: chỉ năm ký tự đầu tiên của mã băm mật khẩu rời khỏi máy chủ của chúng mình.',
      ],
    },
    {
      heading: 'Chúng mình giữ dữ liệu trong bao lâu',
      paragraphs: [
        'Dữ liệu của bạn được giữ lại chừng nào tài khoản còn tồn tại. Các trang nhật ký bạn xóa sẽ vào mục Đã xóa gần đây và bị xóa vĩnh viễn sau 30 ngày, hoặc ngay lập tức nếu bạn chọn “Xóa vĩnh viễn”.',
        'Khi bạn xóa tài khoản trong Cài đặt, tài khoản sẽ bị xóa ngay lập tức: nhật ký, ảnh, những kỷ niệm và lời nhắn bạn đã viết, các thiết bị và khóa của bạn. Người ấy vẫn giữ những kỷ niệm người ấy đã viết. Các bản sao lưu cơ sở dữ liệu đã mã hóa có thể vẫn giữ một bản sao trong tối đa 30 ngày nữa trước khi hết hạn.',
        'Nếu một tài khoản bị đội ngũ của chúng mình đóng (ví dụ theo yêu cầu của bạn qua email), tài khoản sẽ bị khóa ngay và bị xóa sau 7 ngày.',
      ],
    },
    {
      heading: 'Quyền của bạn',
      paragraphs: [
        'Bạn có thể xem và thay đổi tên và email, xuất nhật ký thành sách kỷ niệm, đăng xuất các thiết bị khác, và xóa tài khoản bất cứ lúc nào trong Cài đặt.',
        'Bạn cũng có thể yêu cầu chúng mình cung cấp bản sao thông tin tài khoản mà chúng mình đang giữ, hoặc sửa hay xóa thông tin đó, bằng cách viết thư đến privacy@limy.app. Tùy nơi bạn sống, bạn cũng có thể có quyền khiếu nại với cơ quan bảo vệ dữ liệu.',
      ],
    },
    {
      heading: 'Độ tuổi',
      paragraphs: ['Limy dành cho người từ 16 tuổi trở lên.'],
    },
    {
      heading: 'Thay đổi và liên hệ',
      paragraphs: [
        'Nếu chúng mình thay đổi chính sách này theo cách đáng kể, chúng mình sẽ báo cho bạn trong ứng dụng trước khi thay đổi có hiệu lực. Mọi câu hỏi: privacy@limy.app.',
      ],
    },
  ],
};

export const TERMS_VI: LegalDoc = {
  title: 'Điều khoản sử dụng',
  updated: 'ngày 19 tháng 11 năm 2026',
  intro:
    'Các điều khoản này là thỏa thuận giữa bạn và Limy khi bạn sử dụng ứng dụng. Chúng mình đã cố gắng viết thật ngắn gọn và dễ hiểu.',
  sections: [
    {
      heading: 'Tài khoản của bạn',
      paragraphs: [
        'Bạn cần từ 16 tuổi trở lên. Hãy giữ an toàn mật khẩu đăng nhập, mật khẩu nhật ký và mã khôi phục: vì nhật ký của bạn được mã hóa đầu cuối, chúng mình không thể đặt lại mật khẩu nhật ký hay khôi phục nhật ký nếu thiếu chúng.',
        'Mỗi tài khoản dành cho một người. Bạn chịu trách nhiệm về những gì diễn ra trong tài khoản của mình.',
      ],
    },
    {
      heading: 'Nhật ký là của bạn',
      paragraphs: [
        'Bạn sở hữu những gì bạn viết và những bức ảnh bạn thêm vào. Bạn chỉ cho phép chúng mình những gì cần thiết để lưu trữ và chuyển dữ liệu đã mã hóa của bạn đến thiết bị của bạn và của người ấy, với những gì bạn chia sẻ.',
        'Những kỷ niệm bạn chia sẻ sẽ hiển thị với người ấy trong thời gian hai bạn cùng ở trong một không gian đôi. Mỗi người đều có thể rời đi bất cứ lúc nào; rời không gian đôi hoặc xóa tài khoản sẽ chấm dứt quyền truy cập của bạn ngay lập tức. Những gì người ấy đã xem hoặc đã lưu lại thì không thể lấy lại được.',
      ],
    },
    {
      heading: 'Sử dụng Limy một cách đúng mực',
      paragraphs: [
        'Đừng dùng Limy để làm hại, đe dọa hay theo dõi bất kỳ ai, để vi phạm pháp luật, hoặc để tấn công hay làm quá tải dịch vụ. Đừng tìm cách truy cập những tài khoản hoặc dữ liệu không phải của bạn.',
        'Chúng mình có thể tạm ngưng hoặc đóng những tài khoản vi phạm các điều khoản này. Vì không thể đọc nhật ký, chúng mình hành động dựa trên các báo cáo, trên những gì thấy được dưới dạng siêu dữ liệu, và trên các yêu cầu pháp lý.',
      ],
    },
    {
      heading: 'Về dịch vụ',
      paragraphs: [
        'Limy đang trong giai đoạn thử nghiệm (beta). Chúng mình nỗ lực để giữ ứng dụng hoạt động ổn định và dữ liệu của bạn an toàn, nhưng dịch vụ được cung cấp theo hiện trạng, và các tính năng có thể thay đổi. Nếu nhật ký quan trọng với bạn, thỉnh thoảng hãy làm một cuốn sách kỷ niệm nhé.',
        'Bạn có thể ngừng dùng Limy và xóa tài khoản bất cứ khi nào bạn muốn. Nếu một ngày nào đó Limy ngừng hoạt động, chúng mình sẽ báo trước cho bạn ít nhất 30 ngày để bạn xuất kỷ niệm của mình.',
      ],
    },
    {
      heading: 'Trách nhiệm',
      paragraphs: [
        'Trong phạm vi pháp luật cho phép, Limy không chịu trách nhiệm về các thiệt hại gián tiếp, hoặc về dữ liệu bạn không còn giải mã được do mất mật khẩu nhật ký và mã khôi phục. Không điều nào trong các điều khoản này giới hạn những quyền bạn có theo luật bảo vệ người tiêu dùng.',
      ],
    },
    {
      heading: 'Thay đổi và liên hệ',
      paragraphs: [
        'Nếu chúng mình thay đổi các điều khoản này theo cách đáng kể, chúng mình sẽ báo cho bạn trong ứng dụng trước. Mọi câu hỏi: hello@limy.app.',
      ],
    },
  ],
};

export const LEGAL: Record<Locale, { privacy: LegalDoc; terms: LegalDoc }> = {
  en: { privacy: PRIVACY, terms: TERMS },
  vi: { privacy: PRIVACY_VI, terms: TERMS_VI },
};
