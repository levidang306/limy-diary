import type { Messages } from '../messages';

const vi: Messages['memories'] = {
  kinds: {
    ALL: {
      title: 'Hành trình của chúng mình',
      body: 'Nhật ký riêng của bạn và những kỷ niệm chung, gộp lại cùng nhau.',
    },
    SHARED: {
      title: 'Kỷ niệm chung',
      body: 'Chỉ những kỷ niệm hai bạn chia sẻ với nhau.',
    },
    PERSONAL: {
      title: 'Nhật ký của tôi',
      body: 'Chỉ nhật ký riêng của bạn.',
    },
  },

  scope: {
    whatGoesIn: 'GỒM NHỮNG GÌ',
    period: 'KHOẢNG THỜI GIAN',
    periods: {
      all: 'Toàn bộ',
      year: 'Một năm',
      month: 'Một tháng',
      range: 'Chọn ngày',
    },
    noMemories: 'Chưa có kỷ niệm nào.',
    from: 'TỪ',
    to: 'ĐẾN',
    fromA11y: 'Từ {date}',
    toA11y: 'Đến {date}',
    badRange: 'Ngày bắt đầu đang ở sau ngày kết thúc.',
  },

  keepsake: {
    makeItYours: 'DẤU ẤN RIÊNG',
    showDuration: 'Hiện số ngày hai bạn bên nhau',
    opening: 'Đang mở những kỷ niệm của bạn…',
    empty: 'Khoảng thời gian này chưa có kỷ niệm nào. Bạn thử chọn khoảng khác nhé.',
    daysTogether: { other: '{count} ngày bên nhau' },
    unreadable: {
      other: '{count} trang nhật ký không mở được trên thiết bị này nên đã được bỏ qua.',
    },
    skippedPhotos: { other: '{count} ảnh không tải được.' },
  },

  timeline: {
    subtitle: {
      shared: 'Câu chuyện của hai bạn, từng ngày một',
      personal: 'Câu chuyện của riêng bạn, từng ngày một',
      all: 'Câu chuyện của bạn, từng ngày một',
    },
    zoom: { day: 'Ngày', month: 'Tháng', year: 'Năm', photos: 'Ảnh' },
    filter: { all: 'Tất cả', mine: 'Của tôi', ours: 'Chung' },
    loadError: 'Không tải được kỷ niệm của bạn.',
    loadMoreError: 'Không tải thêm được.',
    search: 'Tìm kiếm kỷ niệm',
    jumpA11y: 'Đi tới một ngày',
    jump: 'Đi tới ngày',
    filmA11y: 'Làm phim kỷ niệm',
    film: 'Phim kỷ niệm',
    searching: 'Đang tìm trên thiết bị này…',
    searched: '{results} · tìm ngay trên thiết bị này',
    fromDay: 'Từ {date} trở về trước · ',
    backToToday: 'Về hôm nay',
    allYears: 'Tất cả các năm',
    noMatch: 'Không có kỷ niệm nào khớp với “{query}”.',
    emptyBefore: {
      title: 'Chưa có gì vào ngày đó hay trước đó',
      body: 'Bạn thử chọn một ngày muộn hơn, hoặc quay về hôm nay nhé.',
    },
    empty: {
      title: 'Dòng thời gian đang chờ bạn',
      body: 'Mỗi trang nhật ký và tấm ảnh bạn lưu giữ sẽ tụ lại ở đây thành một bức tường polaroid nho nhỏ.',
      write: 'Viết nhật ký hôm nay',
    },
    loadOlder: 'Xem kỷ niệm cũ hơn',
    yearsA11y: 'Những năm có kỷ niệm',
    pickHint: 'Chọn một ngày để đọc ngược thời gian từ đó.',
  },

  film: {
    title: 'Phim kỷ niệm',
    titleReady: 'Phim kỷ niệm 🎬',
    subtitle: 'Một thước phim nhỏ về câu chuyện của bạn',
    subtitleHere: 'Một thước phim nhỏ về câu chuyện của bạn, làm ngay trên thiết bị này',
    paused: 'Phim kỷ niệm đang tạm nghỉ một chút. Bạn quay lại sau nhé.',
    webOnly:
      'Hiện phim kỷ niệm chỉ làm được trên bản web của Limy — điện thoại sẽ sớm có thôi. Bạn mở Limy bằng trình duyệt trên máy tính để làm phim nhé.',
    webOnlyError: 'Hiện phim kỷ niệm chỉ làm được trên bản web.',
    privacy:
      'Phim được làm ngay trong trình duyệt này từ cuốn nhật ký đã mã hóa của bạn: nhạc, từng khung hình và cả tệp video. Không có gì được tải lên.',
    privacyPaired:
      'Chỉ những kỷ niệm bạn mở được mới được dùng, nên nhật ký riêng của người ấy sẽ không bao giờ có trong phim.',
    invite: 'Mời người ấy cùng tham gia để làm phim từ những kỷ niệm chung nhé.',
    unsupported:
      'Trình duyệt này chưa làm được video. Bạn thử Chrome, Edge hoặc Safari bản mới nhé.',
    failed: 'Có lỗi xảy ra khi làm phim của bạn. Bạn thử lại nhé.',
    style: 'PHONG CÁCH',
    shape: 'KHUNG HÌNH',
    length: 'ĐỘ DÀI',
    shapes: { vertical: 'Dọc 9:16', square: 'Vuông', landscape: 'Ngang 16:9' },
    lengths: { short: '~30 giây', medium: '~1 phút', long: '~2 phút' },
    picks: 'Chọn những khoảnh khắc đẹp nhất trong {memories}, trải đều suốt khoảng thời gian.',
    picksAny: 'Chọn những khoảnh khắc trải đều suốt khoảng thời gian.',
    titleField: 'Tiêu đề',
    music: 'Nhạc',
    musicHint: 'Tiếng piano nhẹ nhàng, được soạn ngay trên thiết bị của bạn cho riêng bộ phim này',
    stage: {
      music: 'Đang soạn nhạc…',
      finishing: 'Đang hoàn tất…',
      frames: 'Đang quay… {percent}%',
    },
    keepOpen: 'Bạn cứ để tab này mở trong lúc phim đang được làm nhé.',
    ready: 'Phim của bạn đã xong 💞',
    playerLabel: 'Phim kỷ niệm của bạn',
    details: '{duration} · từ {memories} · {format}',
    noMusic: 'không có nhạc (trình duyệt này không hỗ trợ ghép âm thanh)',
    download: 'Tải về',
    notEncrypted: 'Video này không được mã hóa — bạn hãy cất ở nơi riêng tư nhé.',
    makeAnother: 'Làm phim khác',
    make: 'Làm phim của chúng mình 🎬',
    styles: {
      film: {
        name: 'Phim ấm áp',
        a11y: 'Phong cách phim ấm áp',
        body: 'Ảnh tràn màn hình, máy quay lướt chậm',
      },
      polaroid: {
        name: 'Polaroid',
        a11y: 'Phong cách Polaroid',
        body: 'Ảnh đóng khung trên nền dịu nhẹ',
      },
    },
    labels: {
      toBeContinued: 'Còn tiếp…',
      madeWith: 'Được làm bằng Limy',
    },
  },

  book: {
    title: 'Xuất hành trình của chúng mình',
    subtitle: 'Một cuốn sách kỷ niệm, làm ngay trên thiết bị của bạn',
    privacy:
      'Sách được làm ngay trên thiết bị này từ cuốn nhật ký đã mã hóa của bạn — không hề đi qua máy chủ của Limy.',
    privacyPaired:
      'Chỉ những trang bạn mở được mới có trong sách, nên nhật ký riêng của người ấy sẽ không bao giờ xuất hiện.',
    invite: 'Mời người ấy cùng tham gia để làm sách từ những kỷ niệm chung nhé.',
    failed: 'Có lỗi xảy ra khi làm sách của bạn. Bạn thử lại nhé.',
    template: 'MẪU',
    coverTitle: 'Tiêu đề bìa',
    dedication: 'Lời nhắn ở trang đầu (không bắt buộc)',
    dedicationPlaceholder: 'Gửi bạn — cho mọi chiều chủ nhật mưa…',
    includePhotos: 'Kèm ảnh',
    stage: {
      saving: 'Đang ghép các trang lại…',
      layout: 'Đang dàn trang {done}/{total} kỷ niệm',
      layoutPhotos: ' · {done}/{total} ảnh',
    },
    ready: 'Sách của bạn đã xong 📚',
    downloadAgain: 'Tải về lần nữa',
    shareOrSave: 'Chia sẻ hoặc lưu',
    notEncrypted: 'Tệp PDF này không được mã hóa — bạn hãy cất ở nơi riêng tư nhé.',
    makeAnother: 'Làm sách khác',
    make: 'Làm sách của tôi',
    orFilm: 'Hoặc làm phim kỷ niệm 🎬',
    templates: {
      polaroid: {
        name: 'Polaroid',
        a11y: 'Mẫu Polaroid',
        body: 'Trang giấy ấm, ảnh đóng khung',
      },
      classic: {
        name: 'Cổ điển',
        a11y: 'Mẫu Cổ điển',
        body: 'Trang trắng tinh gọn',
      },
    },
    labels: {
      forYou: 'Dành cho bạn,',
      theEnd: 'Còn tiếp…',
      closing:
        'Được làm ngay trên thiết bị của bạn từ cuốn nhật ký mã hóa đầu cuối. Không ai khác — kể cả Limy — có thể đọc được những trang này.',
      madeWith: 'Được làm bằng Limy',
      by: 'của',
      coverFooter: 'SÁCH KỶ NIỆM LIMY',
      feeling: {
        great: 'Cảm thấy tuyệt vời',
        good: 'Cảm thấy vui',
        okay: 'Cảm thấy bình thường',
        low: 'Cảm thấy hơi buồn',
        bad: 'Cảm thấy không ổn',
      },
    },
  },
};

export default vi;
