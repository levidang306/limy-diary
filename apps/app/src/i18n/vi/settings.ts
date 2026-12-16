import type { Messages } from '../messages';

const vi: Messages['settings'] = {
  typeToConfirm: 'Gõ {word} để xác nhận',
  coupleName: '{me} & {partner}',

  home: {
    greeting: {
      morning: 'Chào buổi sáng',
      afternoon: 'Chào buổi chiều',
      evening: 'Chào buổi tối',
    },
    greetingName: '{greeting}, {name}',
    subtitle: 'Cuốn nhật ký nhỏ của hai bạn',
    recently: 'Gần đây',
    writeToday: 'Viết nhật ký hôm nay',
    emptyTitle: 'Chưa có trang nào',
    emptyBody: 'Trang nhật ký đầu tiên của bạn sẽ hiện ở đây. Luôn riêng tư — mặc định là vậy.',
    dailyIdeaTag: 'GỢI Ý HÔM NAY',
    writeAboutIdea: 'Viết về điều này',
    anotherIdea: 'Gợi ý khác',
    onThisDayTag: 'NGÀY NÀY NĂM XƯA',
    reliveMemory: 'Xem lại kỷ niệm này',
    yearsAgo: {
      other: '{count} năm trước vào ngày này',
    },
    monthsAgo: {
      other: '{count} tháng trước vào ngày này',
    },
    milestones: {
      reachedToday: '🎉 Hôm nay là kỷ niệm {milestone} bên nhau!',
      upcoming: '💖 Còn {count} ngày nữa là {milestone}!',
      upcomingTomorrow: '💖 Ngày mai là kỷ niệm {milestone}!',
    },
  },

  profile: {
    exportTitle: 'Xuất hành trình của hai bạn',
    exportDetail: 'Biến kỷ niệm thành một cuốn sách PDF',
    diaryLockTitle: 'Khóa nhật ký',
    diaryLockDetail: 'Mật khẩu nhật ký, mã khôi phục, khóa thiết bị này',
    coupleTitle: 'Không gian đôi',
    coupleDetail: 'Người ấy, ngày hai bạn gặp nhau, lời mời',
    widgetsTitle: 'Widget màn hình chính',
    widgetsDetail: 'Đếm ngày, tâm trạng, khung ảnh & gửi nhanh cho iOS và Android',
    storageTitle: 'Dung lượng ảnh',
    storageDetail: 'Đã dùng {used} / {quota} · đã mã hóa',
    storageChecking: 'Đang kiểm tra…',
    languageDetail: 'Được lưu vào tài khoản và dùng trên thiết bị này',
    devicesTitle: 'Thiết bị đã đăng nhập',
    devicesDetail: 'Xem bạn đang đăng nhập ở đâu và đăng xuất từ xa',
    signInMethodsTitle: 'Phương thức đăng nhập',
    providers: {
      PASSWORD: 'Email & mật khẩu',
      GOOGLE: 'Google',
      FACEBOOK: 'Facebook',
      GITHUB: 'GitHub',
    },
    passwordTitle: 'Đổi mật khẩu',
    passwordDetail: 'Mật khẩu đăng nhập của bạn',
    deleteTitle: 'Xóa tài khoản',
    deleteDetail: 'Xóa vĩnh viễn tài khoản và nhật ký của bạn',
    reportTitle: 'Báo cáo sự cố',
    reportDetail: 'Báo cho đội ngũ Limy về lỗi, tài khoản hoặc sự an toàn của bạn',
    privacyTitle: 'Chính sách quyền riêng tư',
    privacyDetail: 'Những gì Limy thấy được và không thấy được',
    termsTitle: 'Điều khoản sử dụng',
    termsDetail: 'Thỏa thuận giữa bạn và Limy',
    labTitle: 'Phòng thử mã hóa',
    labDetail: 'Tự kiểm tra & đo Argon2id trên thiết bị này',
    signOut: 'Đăng xuất',
    footer: 'Limy {version} · làm bằng cả tấm lòng, dành cho hai người',
  },

  couple: {
    title: 'Không gian đôi',
    subtitle: 'Chỉ hai bạn cùng xem · mã hóa đầu cuối',
    detailsHeading: 'Thông tin của hai bạn',
    saved: 'Đã lưu. Chỉ hai bạn đọc được thông tin này.',
    saveError: 'Chưa lưu được.',
    leaveError: 'Chưa rời được không gian đôi.',
    nameLabel: 'Tên gọi của hai bạn (không bắt buộc)',
    startLabel: 'NGÀY HAI BẠN THÀNH ĐÔI',
    dateWithDays: '{date} · {days}',
    chooseDate: 'Chọn ngày',
    leaveHeading: 'Rời không gian đôi',
    leaveBody: 'Bạn sẽ mất quyền xem kỷ niệm chung ngay lập tức, trên mọi thiết bị.',
    leavePartnerKeeps: '{name} vẫn giữ những kỷ niệm đó.',
    leaveBodyEnd:
      'Nhật ký riêng của bạn không bị ảnh hưởng. Những gì đã được xem thì không thể “xóa khỏi trí nhớ”.',
    leave: 'Rời đi',
    stay: 'Ở lại',
    leaveStart: 'Rời không gian đôi…',
  },

  coupleCard: {
    verifyEmailFirst: 'Bạn xác nhận email trước (xem phía trên), rồi hãy mời người ấy nhé.',
    shareMessage:
      'Cùng mình viết Limy nhé — cuốn nhật ký nhỏ cho hai người 💞\n{link}\n\nHoặc nhập mã này trong ứng dụng: {code}',
    inviteHeading: 'Mời người thương của bạn',
    inviteBody:
      'Gửi một đường liên kết riêng tư để cùng nhau lưu giữ kỷ niệm. Chỉ hai bạn đọc được.',
    invitePartner: 'Mời người ấy',
    haveCode: 'Mình có mã mời',
    yourPartner: 'người ấy',
    waitingHeading: 'Đang chờ {name}',
    waitingBody:
      'Bạn đã bắt đầu một cuốn nhật ký mới, nên thiết bị này chưa mở được kỷ niệm chung. Khi {name} mở Limy, ứng dụng sẽ nhờ người ấy chia sẻ lại khóa không gian đôi.',
    safetyCodeBefore: 'Mã an toàn của bạn: ',
    safetyCodeAfter: ' — {name} sẽ thấy đúng mã này.',
    sendToPartner: 'Gửi mã này cho người ấy',
    inviteCodeA11y: 'Mã mời {code}',
    codeNote:
      'Chỉ dùng được một lần, trong 7 ngày. Bản thân mã chính là chìa khóa — chỉ gửi cho người ấy thôi nhé.',
    linkCopied: 'Đã sao chép liên kết ✓',
    shareLink: 'Chia sẻ liên kết mời',
    newCode: 'Tạo mã mới',
    createNote: 'Tạo một mã mời riêng tư để gửi cho người ấy.',
    createCode: 'Tạo mã mời',
    togetherA11y: { other: '{count} ngày bên nhau' },
    daysTogether: { other: ' ngày bên nhau' },
    addStartDate: 'Thêm ngày hai bạn thành đôi',
    partnerNewDiary: '{name} đã bắt đầu một cuốn nhật ký mới',
    partnerNewDiaryBody:
      'Hãy chia sẻ lại khóa không gian đôi để người ấy đọc được kỷ niệm chung. Nếu được, bạn kiểm tra xem mã an toàn này có khớp với mã trên điện thoại của người ấy không: ',
    shareKey: 'Chia sẻ khóa của hai bạn',
  },

  coupleStore: {
    loadError: 'Chưa tải được không gian đôi của bạn.',
    codeMismatch: 'Mã này không khớp với lời mời. Bạn kiểm tra lại rồi thử lần nữa nhé.',
    noSpace: 'Bạn chưa có không gian đôi.',
    noKey: 'Thiết bị này chưa có khóa không gian đôi của bạn.',
    nothingToShare: 'Chưa có gì để chia sẻ.',
  },

  devices: {
    title: 'Thiết bị đã đăng nhập',
    subtitle: 'Hãy đăng xuất những thiết bị bạn không nhận ra.',
    loadError: 'Chưa tải được danh sách thiết bị.',
    revokeError: 'Chưa đăng xuất được thiết bị đó.',
    platform: {
      IOS: 'iPhone / iPad',
      ANDROID: 'Android',
      WEB: 'Trình duyệt web',
    },
    thisDevice: 'thiết bị này',
    activeNow: 'đang hoạt động',
    activeMinutes: 'hoạt động {count} phút trước',
    activeHours: 'hoạt động {count} giờ trước',
    activeDays: { other: 'hoạt động {count} ngày trước' },
    signOut: 'Đăng xuất',
  },

  diaryLock: {
    title: 'Khóa nhật ký',
    subtitle:
      'Nhật ký của bạn được mã hóa đầu cuối. Các khóa này không bao giờ rời khỏi thiết bị của bạn khi chưa được mã hóa.',
    recovered:
      'Đã mở khóa bằng mã khôi phục. Nếu bạn quên mật khẩu nhật ký, hãy chọn mật khẩu mới bên dưới.',
    changeHeading: 'Đổi mật khẩu nhật ký',
    changeBody:
      'Cần dùng khi bạn đăng nhập trên thiết bị mới. Các trang nhật ký không cần mã hóa lại.',
    mismatch: 'Hai mật khẩu nhật ký chưa khớp nhau.',
    changed: 'Đã đổi mật khẩu nhật ký. Hãy dùng mật khẩu mới trên thiết bị tiếp theo.',
    changeError: 'Chưa đổi được mật khẩu nhật ký.',
    newPassphrase: 'Mật khẩu nhật ký mới',
    typeAgain: 'Nhập lại lần nữa',
    changeButton: 'Đổi mật khẩu nhật ký',
    recoveryHeading: 'Mã khôi phục',
    recoveryBody:
      'Bị mất, hoặc nghĩ rằng có người khác đã thấy? Hãy tạo mã mới — mã cũ sẽ hết hiệu lực.',
    recoverySaved: 'Đã lưu mã khôi phục mới. Mã cũ không còn dùng được nữa.',
    recoveryError: 'Chưa lưu được mã mới.',
    useNewCode: 'Dùng mã mới này',
    savedIt: 'Mình đã lưu lại rồi',
    createCode: 'Tạo mã khôi phục mới',
    lockBrowserHeading: 'Khóa trình duyệt này',
    lockDeviceHeading: 'Khóa thiết bị này',
    lockBrowserBody:
      'Xóa khóa nhật ký khỏi trình duyệt này. Bạn sẽ cần mật khẩu nhật ký để mở lại nhật ký ở đây. Khi đăng xuất, việc này diễn ra tự động.',
    lockDeviceBody:
      'Xóa khóa nhật ký khỏi thiết bị này. Bạn sẽ cần mật khẩu nhật ký để mở lại nhật ký ở đây. Khi đăng xuất, việc này diễn ra tự động.',
    lockNow: 'Khóa ngay',
  },

  password: {
    title: 'Đổi mật khẩu',
    subtitle: 'Các thiết bị khác sẽ bị đăng xuất. Mật khẩu nhật ký của bạn không thay đổi.',
    tooShort: 'Mật khẩu mới cần ít nhất {min} ký tự.',
    done: 'Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.',
    current: 'Mật khẩu hiện tại',
    new: 'Mật khẩu mới',
    hint: 'Ít nhất {min} ký tự.',
    button: 'Đổi mật khẩu',
  },

  report: {
    title: 'Báo cáo sự cố',
    subtitle: 'Kể cho đội ngũ Limy chuyện gì đang xảy ra',
    notice:
      'Những gì bạn viết ở đây được gửi đến đội ngũ Limy dưới dạng văn bản thường để chúng mình đọc được. Không có gì từ nhật ký của bạn được đính kèm — đừng dán vào đây điều gì bạn muốn giữ riêng tư nhé.',
    reason: {
      BUG: { title: 'Có gì đó không hoạt động', body: 'Lỗi, ứng dụng bị thoát, chạy chậm' },
      ACCOUNT: { title: 'Tài khoản của tôi', body: 'Đăng nhập, email, khóa nhật ký' },
      PRIVACY: { title: 'Quyền riêng tư', body: 'Câu hỏi hoặc lo lắng về dữ liệu của tôi' },
      SAFETY: { title: 'Tôi không thấy an toàn', body: 'Chuyện liên quan đến mối quan hệ của tôi' },
      OTHER: { title: 'Chuyện khác', body: 'Ý tưởng và mọi điều khác' },
    },
    whatAbout: 'VỀ VẤN ĐỀ GÌ?',
    whoAbout: 'VỀ AI?',
    aboutPartner: 'Về {name}',
    aboutMyPartner: 'Về người ấy',
    aboutPartnerBody:
      'Đội ngũ sẽ thấy báo cáo liên quan đến tài khoản nào. Người ấy không được báo.',
    aboutApp: 'Về ứng dụng',
    aboutAppBody: 'Không liên quan đến ai cả',
    detailsLabel: 'Kể thêm cho chúng mình',
    detailsPlaceholder: 'Chuyện gì đã xảy ra? Bạn mong đợi điều gì?',
    send: 'Gửi đến đội ngũ Limy',
    thanksTitle: 'Cảm ơn bạn',
    thanksSubtitle: 'Tin nhắn của bạn đã đến đội ngũ Limy.',
    thanksSafety:
      'Chúng mình sẽ xem sớm nhất có thể. Nếu bạn đang gặp nguy hiểm ngay lúc này, hãy gọi số khẩn cấp tại nơi bạn sống.',
    thanksDefault:
      'Chúng mình đọc mọi tin nhắn. Nếu cần thêm thông tin, chúng mình sẽ gửi email cho bạn.',
  },

  deleteAccount: {
    title: 'Xóa tài khoản',
    subtitle: 'Không thể hoàn tác',
    removes: 'Xóa tài khoản sẽ xóa ngay lập tức:',
    itemDiary: '• nhật ký riêng, bản nháp và ảnh của bạn',
    itemShared: '• những kỷ niệm bạn đã chia sẻ, cùng các lời nhắn và cảm xúc của bạn',
    itemSharedWith:
      '• những kỷ niệm bạn đã chia sẻ với {name}, cùng các lời nhắn và cảm xúc của bạn',
    itemAccount: '• tài khoản, thiết bị và các khóa nhật ký của bạn',
    partnerKeeps:
      '{name} vẫn giữ những kỷ niệm người ấy đã viết. Bạn sẽ rời không gian đôi, và ứng dụng của người ấy sẽ tạo mới khóa chung.',
    noWayBack: 'Sau đó, Limy không thể khôi phục lại bất cứ thứ gì.',
    exportFirst: 'Làm một cuốn sách kỷ niệm từ nhật ký của bạn trước →',
    password: 'Mật khẩu của bạn',
    wrongPassword: 'Mật khẩu chưa đúng.',
    reauth:
      'Để an toàn, bạn hãy đăng xuất rồi đăng nhập lại, sau đó quay lại đây trong vòng 10 phút.',
    button: 'Xóa vĩnh viễn tài khoản của tôi',
    keep: 'Giữ tài khoản',
  },

  legal: {
    updated: 'Cập nhật lần cuối: {date}',
  },
};

export default vi;
