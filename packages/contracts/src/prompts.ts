import { z } from 'zod';

export const promptCategorySchema = z.enum(['daily', 'memory', 'gratitude', 'deep', 'fun', 'ldr']);
export type PromptCategory = z.infer<typeof promptCategorySchema>;

export const couplePromptSchema = z.object({
  id: z.string(),
  category: promptCategorySchema,
  en: z.string().min(1),
  vi: z.string().min(1),
});
export type CouplePrompt = z.infer<typeof couplePromptSchema>;

export const COUPLE_PROMPTS: readonly CouplePrompt[] = [
  // --- Daily check-ins (18) ---
  {
    id: 'prompt-daily-01',
    category: 'daily',
    en: 'What made you smile or laugh out loud today?',
    vi: 'Điều gì hôm nay đã khiến bạn mỉm cười hoặc bật cười?',
  },
  {
    id: 'prompt-daily-02',
    category: 'daily',
    en: 'What was the sweetest little moment we shared today?',
    vi: 'Khoảnh khắc ngọt ngào nhất giữa hai đứa hôm nay là gì?',
  },
  {
    id: 'prompt-daily-03',
    category: 'daily',
    en: 'What happened today that you wish I was there beside you for?',
    vi: 'Hôm nay có điều gì mà bạn ước có người ấy ở bên cạnh cùng chứng kiến?',
  },
  {
    id: 'prompt-daily-04',
    category: 'daily',
    en: 'What meal or treat brought you comfort today?',
    vi: 'Món ăn hoặc thức uống nào hôm nay mang lại cho bạn cảm giác dễ chịu nhất?',
  },
  {
    id: 'prompt-daily-05',
    category: 'daily',
    en: 'What is one thing that drained your energy today, and how can I help you recharge?',
    vi: 'Điều gì khiến bạn tốn nhiều năng lượng hôm nay, và người ấy có thể giúp bạn nạp lại bằng cách nào?',
  },
  {
    id: 'prompt-daily-06',
    category: 'daily',
    en: 'What was the weather or scenery like today, and what mood did it bring you?',
    vi: 'Thời tiết hoặc khung cảnh hôm nay thế nào, và nó mang lại cho bạn tâm trạng gì?',
  },
  {
    id: 'prompt-daily-07',
    category: 'daily',
    en: 'What is something new or unexpected you noticed today?',
    vi: 'Hôm nay bạn nhận ra hoặc khám phá được điều gì mới mẻ, bất ngờ?',
  },
  {
    id: 'prompt-daily-08',
    category: 'daily',
    en: 'What is one tiny win you are quietly proud of today?',
    vi: 'Một chiến thắng nhỏ nào hôm nay khiến bạn thầm thấy tự hào về bản thân?',
  },
  {
    id: 'prompt-daily-09',
    category: 'daily',
    en: 'Which moment today reminded you of me out of nowhere?',
    vi: 'Khoảnh khắc nào hôm nay bất chợt khiến bạn nhớ đến người ấy?',
  },
  {
    id: 'prompt-daily-10',
    category: 'daily',
    en: 'If today had a color and a soundtrack, what would they be?',
    vi: 'Nếu hôm nay có một màu sắc và một bản nhạc nền, đó sẽ là gì?',
  },
  {
    id: 'prompt-daily-11',
    category: 'daily',
    en: 'What is something you are looking forward to tomorrow?',
    vi: 'Có điều gì nhỏ bé mà bạn đang mong chờ vào ngày mai không?',
  },
  {
    id: 'prompt-daily-12',
    category: 'daily',
    en: 'How is your heart feeling tonight on a scale from calm ocean to busy storm?',
    vi: 'Tối nay lòng bạn đang giống mặt biển êm đềm hay cơn gió vội vã?',
  },
  {
    id: 'prompt-daily-13',
    category: 'daily',
    en: 'What conversation or message today stayed on your mind?',
    vi: 'Cuộc trò chuyện hay tin nhắn nào hôm nay vẫn còn đọng lại trong suy nghĩ của bạn?',
  },
  {
    id: 'prompt-daily-14',
    category: 'daily',
    en: 'What part of your routine felt especially cozy or grounding today?',
    vi: 'Phần nào trong nhịp sinh hoạt hôm nay mang lại cho bạn cảm giác ấm áp và vững vàng nhất?',
  },
  {
    id: 'prompt-daily-15',
    category: 'daily',
    en: 'What would make tonight feel like the gentlest ending to your day?',
    vi: 'Điều gì sẽ khiến tối nay trở thành cái kết dịu dàng nhất cho ngày của bạn?',
  },
  {
    id: 'prompt-daily-16',
    category: 'daily',
    en: 'What is something kind you did for yourself today, or wish you had time to do?',
    vi: 'Hôm nay bạn đã tự chiều chuộng bản thân điều gì, hoặc ước mình có thời gian làm điều gì?',
  },
  {
    id: 'prompt-daily-17',
    category: 'daily',
    en: 'Share one ordinary detail from today that you never want to forget.',
    vi: 'Chia sẻ một chi tiết thật bình dị của hôm nay mà bạn muốn lưu giữ mãi.',
  },
  {
    id: 'prompt-daily-18',
    category: 'daily',
    en: 'What is one thing I can do this week to make your days feel lighter?',
    vi: 'Tuần này người ấy có thể làm một điều gì để những ngày của bạn nhẹ nhàng hơn?',
  },

  // --- Memories (17) ---
  {
    id: 'prompt-memory-01',
    category: 'memory',
    en: 'Describe the exact moment you first realized you had feelings for me.',
    vi: 'Kể lại khoảnh khắc chính xác bạn nhận ra mình đã rung động trước người ấy.',
  },
  {
    id: 'prompt-memory-02',
    category: 'memory',
    en: 'What is your favorite trip or little adventure we have taken together so far?',
    vi: 'Chuyến đi hoặc chuyến phiêu lưu nhỏ đáng nhớ nhất của hai đứa mình là chuyến nào?',
  },
  {
    id: 'prompt-memory-03',
    category: 'memory',
    en: 'What was our funniest mishap or awkward moment that we still laugh about?',
    vi: 'Sự cố hoặc kỷ niệm ngố tàu buồn cười nhất của hai đứa mà giờ nghĩ lại vẫn cười là gì?',
  },
  {
    id: 'prompt-memory-04',
    category: 'memory',
    en: 'What was our very first date like from your point of view?',
    vi: 'Buổi hẹn hò đầu tiên của hai đứa trông như thế nào qua góc nhìn của bạn?',
  },
  {
    id: 'prompt-memory-05',
    category: 'memory',
    en: 'Which photo of us always brings back the warmest feelings whenever you see it?',
    vi: 'Tấm ảnh nào của hai đứa mỗi khi nhìn lại đều khiến bạn thấy ấm lòng nhất?',
  },
  {
    id: 'prompt-memory-06',
    category: 'memory',
    en: 'Recall a quiet evening or rainy day when we simply enjoyed each other’s presence.',
    vi: 'Nhớ lại một buổi tối êm đềm hay ngày mưa hai đứa chỉ ngồi cạnh nhau bình yên.',
  },
  {
    id: 'prompt-memory-07',
    category: 'memory',
    en: 'What was a challenge we faced together that ended up making our bond stronger?',
    vi: 'Một khó khăn hay thử thách nào hai đứa từng cùng nhau vượt qua giúp hiểu nhau hơn?',
  },
  {
    id: 'prompt-memory-08',
    category: 'memory',
    en: 'What do you remember about the first time we held hands or hugged?',
    vi: 'Bạn còn nhớ cảm giác lần đầu tiên hai đứa nắm tay hoặc ôm nhau không?',
  },
  {
    id: 'prompt-memory-09',
    category: 'memory',
    en: 'Which meal we shared together still makes you nostalgic when you taste it?',
    vi: 'Bữa ăn nào hai đứa từng ăn cùng nhau mà mỗi lần nếm lại bạn vẫn thấy bồi hồi?',
  },
  {
    id: 'prompt-memory-10',
    category: 'memory',
    en: 'What was the first gift, letter, or surprise between us that genuinely touched you?',
    vi: 'Món quà, lá thư hay điều bất ngờ đầu tiên nào giữa hai đứa khiến bạn thật sự xúc động?',
  },
  {
    id: 'prompt-memory-11',
    category: 'memory',
    en: 'Recall a late-night talk where we completely lost track of time.',
    vi: 'Nhớ lại một cuộc trò chuyện đêm khuya khi hai đứa mải mê nói chuyện quên cả thời gian.',
  },
  {
    id: 'prompt-memory-12',
    category: 'memory',
    en: 'What season of the year holds the most precious memories of us?',
    vi: 'Mùa nào trong năm lưu giữ nhiều kỷ niệm quý giá nhất của hai đứa mình?',
  },
  {
    id: 'prompt-memory-13',
    category: 'memory',
    en: 'What was a small, unplanned detour that turned into one of our best days?',
    vi: 'Một lần rẽ ngang hay thay đổi kế hoạch bất ngờ nào đã biến thành ngày đẹp nhất của hai đứa?',
  },
  {
    id: 'prompt-memory-14',
    category: 'memory',
    en: 'Describe a moment when you looked at me and thought, "I am so glad it is you."',
    vi: 'Kể về một khoảnh khắc bạn nhìn người ấy và thầm nghĩ "May quá, người đó là bạn."',
  },
  {
    id: 'prompt-memory-15',
    category: 'memory',
    en: 'Which inside joke of ours has the best origin story?',
    vi: 'Câu đùa riêng nào của hai đứa có nguồn gốc đáng nhớ và buồn cười nhất?',
  },
  {
    id: 'prompt-memory-16',
    category: 'memory',
    en: 'What place in the city or world feels forever tied to our story now?',
    vi: 'Nơi chốn nào trong thành phố hay trên thế giới giờ đây luôn gắn liền với câu chuyện của hai đứa?',
  },
  {
    id: 'prompt-memory-17',
    category: 'memory',
    en: 'If you could relive one ordinary afternoon with me from this past year, which one would it be?',
    vi: 'Nếu được sống lại một buổi chiều bình thường bên nhau trong năm vừa qua, bạn sẽ chọn buổi chiều nào?',
  },

  // --- Gratitude (16) ---
  {
    id: 'prompt-gratitude-01',
    category: 'gratitude',
    en: 'What is one small, quiet thing your partner did recently that made you feel deeply cared for?',
    vi: 'Một cử chỉ nhỏ mà người ấy làm gần đây khiến bạn cảm thấy được yêu thương là gì?',
  },
  {
    id: 'prompt-gratitude-02',
    category: 'gratitude',
    en: 'What quality or strength in your partner do you admire most?',
    vi: 'Phẩm chất hoặc thế mạnh nào ở người ấy khiến bạn khâm phục và trân trọng nhất?',
  },
  {
    id: 'prompt-gratitude-03',
    category: 'gratitude',
    en: 'How has being together helped you grow or feel more confident in yourself?',
    vi: 'Từ khi bên nhau, người ấy đã giúp bạn trưởng thành hoặc tự tin hơn về bản thân ra sao?',
  },
  {
    id: 'prompt-gratitude-04',
    category: 'gratitude',
    en: 'What little habit of your partner do you secretly find endearing?',
    vi: 'Thói quen nhỏ nào của người ấy mà bạn thầm thấy rất đáng yêu?',
  },
  {
    id: 'prompt-gratitude-05',
    category: 'gratitude',
    en: 'Thank your partner for something meaningful that you haven’t mentioned in a while.',
    vi: 'Gửi lời cảm ơn chân thành đến người ấy vì một điều bạn chưa có dịp nhắc lại gần đây.',
  },
  {
    id: 'prompt-gratitude-06',
    category: 'gratitude',
    en: 'What makes you feel most safe, calm, and grounded when you are with your partner?',
    vi: 'Điều gì khiến bạn thấy bình yên, an tâm và vững lòng nhất khi ở bên người ấy?',
  },
  {
    id: 'prompt-gratitude-07',
    category: 'gratitude',
    en: 'What is a way your partner shows love without even using words?',
    vi: 'Người ấy thường thể hiện tình yêu theo cách nào mà không cần nói thành lời?',
  },
  {
    id: 'prompt-gratitude-08',
    category: 'gratitude',
    en: 'When was the last time your partner showed patience with you when you really needed it?',
    vi: 'Lần gần nhất người ấy kiên nhẫn với bạn đúng lúc bạn cần nhất là khi nào?',
  },
  {
    id: 'prompt-gratitude-09',
    category: 'gratitude',
    en: 'What part of our daily rhythm together are you most thankful for right now?',
    vi: 'Điều gì trong nhịp sống thường ngày của hai đứa khiến bạn thấy biết ơn nhất lúc này?',
  },
  {
    id: 'prompt-gratitude-10',
    category: 'gratitude',
    en: 'What is something your partner remembers about you that makes you feel truly known?',
    vi: 'Chi tiết nào về bạn mà người ấy luôn nhớ kỹ khiến bạn cảm thấy mình thực sự được quan tâm?',
  },
  {
    id: 'prompt-gratitude-11',
    category: 'gratitude',
    en: 'How does your partner’s voice or laugh change your mood on a hard day?',
    vi: 'Giọng nói hoặc tiếng cười của người ấy thay đổi tâm trạng bạn ra sao trong một ngày mệt mỏi?',
  },
  {
    id: 'prompt-gratitude-12',
    category: 'gratitude',
    en: 'What is one hard season in your life that your partner made easier just by staying by your side?',
    vi: 'Có giai đoạn khó khăn nào trong đời bạn đã nhẹ đi rất nhiều chỉ vì có người ấy ở cạnh?',
  },
  {
    id: 'prompt-gratitude-13',
    category: 'gratitude',
    en: 'What kind of kindness do you see your partner giving to other people that makes you proud?',
    vi: 'Sự tử tế nào người ấy dành cho mọi người xung quanh khiến bạn luôn tự hào?',
  },
  {
    id: 'prompt-gratitude-14',
    category: 'gratitude',
    en: 'What is a small sacrifice or effort your partner made for us that you noticed and treasured?',
    vi: 'Một sự cố gắng hay nhường nhịn nhỏ nào của người ấy dành cho hai đứa mà bạn luôn ghi lòng?',
  },
  {
    id: 'prompt-gratitude-15',
    category: 'gratitude',
    en: 'What do you love most about the way we repair and come back closer after a disagreement?',
    vi: 'Bạn trân trọng điều gì nhất ở cách hai đứa mình làm lành và hiểu nhau hơn sau những lần bất đồng?',
  },
  {
    id: 'prompt-gratitude-16',
    category: 'gratitude',
    en: 'Write three short words of appreciation you want your partner to carry with them tomorrow.',
    vi: 'Viết ba điều ngắn gọn bạn biết ơn muốn người ấy mang theo bên mình suốt ngày mai.',
  },

  // --- Deep connection (17) ---
  {
    id: 'prompt-deep-01',
    category: 'deep',
    en: 'What is a quiet dream or goal for our future that you keep close to your heart?',
    vi: 'Một ước mơ hoặc dự định tương lai cho hai đứa mà bạn luôn ấp ủ trong tim là gì?',
  },
  {
    id: 'prompt-deep-02',
    category: 'deep',
    en: 'When do you feel most understood and genuinely seen by your partner?',
    vi: 'Khi nào bạn cảm thấy được người ấy thấu hiểu và lắng nghe trọn vẹn nhất?',
  },
  {
    id: 'prompt-deep-03',
    category: 'deep',
    en: 'What does "home" feel like to you in the context of our relationship?',
    vi: 'Đối với bạn, cảm giác "nhà" khi nghĩ về tình yêu của hai đứa là như thế nào?',
  },
  {
    id: 'prompt-deep-04',
    category: 'deep',
    en: 'How do you picture the two of us ten years from today?',
    vi: 'Bạn hình dung hai đứa mình sau mười năm nữa sẽ trông như thế nào?',
  },
  {
    id: 'prompt-deep-05',
    category: 'deep',
    en: 'What is a promise to your partner you want to quietly renew today?',
    vi: 'Một lời hứa với người ấy mà bạn muốn thầm nhắc nhớ và giữ gìn hôm nay là gì?',
  },
  {
    id: 'prompt-deep-06',
    category: 'deep',
    en: 'What is something you’ve been reflecting on that you’d love to gently talk through together?',
    vi: 'Có điều gì bạn đang trăn trở gần đây mà muốn nhẹ nhàng chia sẻ cùng người ấy không?',
  },
  {
    id: 'prompt-deep-07',
    category: 'deep',
    en: 'What kind of support helps you most when you are stressed: listening, advice, or quiet company?',
    vi: 'Khi bạn căng thẳng, cách đồng hành nào giúp bạn nhiều nhất: lắng nghe, góp ý hay chỉ lặng lẽ bên cạnh?',
  },
  {
    id: 'prompt-deep-08',
    category: 'deep',
    en: 'What tradition would you love for the two of us to keep every single year?',
    vi: 'Truyền thống riêng nào bạn muốn hai đứa mình duy trì đều đặn mỗi năm?',
  },
  {
    id: 'prompt-deep-09',
    category: 'deep',
    en: 'What has loving each other taught you about your own heart?',
    vi: 'Việc yêu nhau đã dạy cho bạn điều gì mới về chính trái tim mình?',
  },
  {
    id: 'prompt-deep-10',
    category: 'deep',
    en: 'What is a fear you used to carry that feels smaller now that we are together?',
    vi: 'Có nỗi sợ nào bạn từng mang theo mà giờ đây đã nhỏ bé hơn khi có hai đứa bên nhau?',
  },
  {
    id: 'prompt-deep-11',
    category: 'deep',
    en: 'How have we changed for the better since the day we first met?',
    vi: 'Hai đứa mình đã thay đổi theo hướng tốt đẹp hơn thế nào kể từ ngày đầu tiên gặp gỡ?',
  },
  {
    id: 'prompt-deep-12',
    category: 'deep',
    en: 'What values do you want to be at the center of the life we build together?',
    vi: 'Những giá trị nào bạn muốn đặt ở trung tâm của cuộc sống hai đứa cùng xây dựng?',
  },
  {
    id: 'prompt-deep-13',
    category: 'deep',
    en: 'Is there a gentle boundary or need you want to share so we can love each other even better?',
    vi: 'Có mong muốn hay ranh giới dịu dàng nào bạn muốn chia sẻ để hai đứa yêu nhau tốt hơn không?',
  },
  {
    id: 'prompt-deep-14',
    category: 'deep',
    en: 'What does growing old together look like in your favorite daydream?',
    vi: 'Trong tưởng tượng đẹp nhất của bạn, hình ảnh hai đứa già đi cùng nhau trông ra sao?',
  },
  {
    id: 'prompt-deep-15',
    category: 'deep',
    en: 'When you feel overwhelmed, what sentence from me brings your shoulders back down?',
    vi: 'Những lúc bạn quá tải, câu nói nào từ người ấy luôn giúp bạn thả lỏng và nhẹ nhõm hơn?',
  },
  {
    id: 'prompt-deep-16',
    category: 'deep',
    en: 'What chapter of our relationship are we in right now, and what title would you give it?',
    vi: 'Chuyện tình của hai đứa hiện đang ở chương nào, và bạn muốn đặt tên cho chương này là gì?',
  },
  {
    id: 'prompt-deep-17',
    category: 'deep',
    en: 'What is one thing you hope we never stop doing, no matter how busy life gets?',
    vi: 'Có điều gì bạn mong hai đứa sẽ không bao giờ ngừng làm, dù cuộc sống có bận rộn đến đâu?',
  },

  // --- Fun & playful (16) ---
  {
    id: 'prompt-fun-01',
    category: 'fun',
    en: 'If we could teleport anywhere in the world for one dinner tonight, where are we going?',
    vi: 'Nếu được dịch chuyển tức thời đến bất kỳ đâu ăn tối tối nay, hai đứa sẽ đi đâu?',
  },
  {
    id: 'prompt-fun-02',
    category: 'fun',
    en: 'What song feels like the official soundtrack of our relationship right now?',
    vi: 'Bài hát nào đang là "nhạc phim" đúng nhất cho chuyện tình của hai đứa lúc này?',
  },
  {
    id: 'prompt-fun-03',
    category: 'fun',
    en: 'If we were characters in a movie or storybook, who would we be?',
    vi: 'Nếu hai đứa là nhân vật trong một bộ phim hay truyện tranh, đó sẽ là ai?',
  },
  {
    id: 'prompt-fun-04',
    category: 'fun',
    en: 'What is your partner’s signature phrase or facial expression that always gives them away?',
    vi: 'Câu cửa miệng hay biểu cảm đặc trưng nào của người ấy khiến bạn nhận ra ngay?',
  },
  {
    id: 'prompt-fun-05',
    category: 'fun',
    en: 'Describe your perfect lazy Sunday together with zero screens allowed.',
    vi: 'Mô tả ngày Chủ nhật lười biếng hoàn hảo của hai đứa mà không chạm vào điện thoại hay màn hình.',
  },
  {
    id: 'prompt-fun-06',
    category: 'fun',
    en: 'If you had one wish you could grant your partner right this minute, what would you choose?',
    vi: 'Nếu có thể biến một điều ước của người ấy thành hiện thực ngay lúc này, bạn sẽ ước gì?',
  },
  {
    id: 'prompt-fun-07',
    category: 'fun',
    en: 'If we opened a tiny café or bookshop together, what would we name it and serve?',
    vi: 'Nếu hai đứa mở chung một quán cà phê hay tiệm sách nhỏ, ta sẽ đặt tên gì và bán món gì?',
  },
  {
    id: 'prompt-fun-08',
    category: 'fun',
    en: 'What quirky hobby or class should we try together purely for the laughs?',
    vi: 'Sở thích hay lớp học thú vị nào hai đứa nên thử cùng nhau chỉ để có những trận cười sảng khoái?',
  },
  {
    id: 'prompt-fun-09',
    category: 'fun',
    en: 'If we had to cook a three-course feast for each other, who is head chef and who is taste tester?',
    vi: 'Nếu hai đứa nấu một bữa tiệc ba món cho nhau, ai sẽ là bếp trưởng và ai chuyên nếm thử?',
  },
  {
    id: 'prompt-fun-10',
    category: 'fun',
    en: 'What animal pair best matches our personalities when we are together?',
    vi: 'Cặp đôi con vật nào phản ánh đúng nhất tính cách của hai đứa khi ở bên nhau?',
  },
  {
    id: 'prompt-fun-11',
    category: 'fun',
    en: 'If we swapped lives for 24 hours, what part of my day would surprise you most?',
    vi: 'Nếu hai đứa hoán đổi cuộc sống trong 24 giờ, phần nào trong ngày của người ấy sẽ khiến bạn bất ngờ nhất?',
  },
  {
    id: 'prompt-fun-12',
    category: 'fun',
    en: 'Design our ultimate cozy blanket-fort movie marathon: what three films are on the list?',
    vi: 'Thiết kế đêm xem phim ấm cúng nhất của hai đứa: ba bộ phim nào chắc chắn phải có trong danh sách?',
  },
  {
    id: 'prompt-fun-13',
    category: 'fun',
    en: 'What spontaneous weekend road trip should we put on our shared bucket list next?',
    vi: 'Chuyến đi chơi cuối tuần ngẫu hứng nào hai đứa nên thêm ngay vào danh sách mơ ước chung?',
  },
  {
    id: 'prompt-fun-14',
    category: 'fun',
    en: 'If our love story had a signature dessert, what flavors would be inside?',
    vi: 'Nếu chuyện tình của hai đứa là một món tráng miệng đặc trưng, nó sẽ có những hương vị nào?',
  },
  {
    id: 'prompt-fun-15',
    category: 'fun',
    en: 'What silly superpower would make our dates ten times more magical?',
    vi: 'Siêu năng lực ngộ nghĩnh nào sẽ khiến những buổi hẹn của hai đứa thú vị gấp mười lần?',
  },
  {
    id: 'prompt-fun-16',
    category: 'fun',
    en: 'Guess what your partner is going to answer for their dream vacation right now!',
    vi: 'Thử đoán xem người ấy sẽ chọn kỳ nghỉ trong mơ nào ngay lúc này!',
  },

  // --- Long-Distance & Across Time Zones (18) ---
  {
    id: 'prompt-ldr-01',
    category: 'ldr',
    en: 'What is the very first thing you want us to do in the first ten minutes of our next reunion?',
    vi: 'Điều đầu tiên bạn muốn hai đứa làm trong mười phút đầu tiên khi gặp lại nhau là gì?',
  },
  {
    id: 'prompt-ldr-02',
    category: 'ldr',
    en: 'Describe what is right outside your window at this exact hour so I can picture your world.',
    vi: 'Kể cho người ấy nghe khung cảnh ngoài cửa sổ chỗ bạn ngay giờ phút này để cùng hình dung thế giới của bạn.',
  },
  {
    id: 'prompt-ldr-03',
    category: 'ldr',
    en: 'What little ritual helps you feel closest to me even when we are miles apart?',
    vi: 'Thói quen nhỏ nào giúp bạn cảm thấy gần người ấy nhất dù hai đứa đang cách xa nhau?',
  },
  {
    id: 'prompt-ldr-04',
    category: 'ldr',
    en: 'Which ordinary errand or walk would you love to do side by side once we are in the same city?',
    vi: 'Việc vặt hay đoạn đường đi bộ bình thường nào bạn mong nhất sẽ được làm cạnh nhau khi ở cùng thành phố?',
  },
  {
    id: 'prompt-ldr-05',
    category: 'ldr',
    en: 'What object, scent, or song in your room immediately makes you feel like I am nearby?',
    vi: 'Món đồ, mùi hương hay bài hát nào trong phòng bạn luôn mang lại cảm giác như người ấy đang ở rất gần?',
  },
  {
    id: 'prompt-ldr-06',
    category: 'ldr',
    en: 'Plan our next virtual date night from start to finish — what are we watching, eating, or playing?',
    vi: 'Lên kế hoạch cho buổi hẹn online tiếp theo của hai đứa — mình sẽ xem gì, ăn gì hay chơi gì cùng nhau?',
  },
  {
    id: 'prompt-ldr-07',
    category: 'ldr',
    en: 'What time of day do you miss me the most, and what are you usually doing then?',
    vi: 'Khoảng thời gian nào trong ngày bạn nhớ người ấy nhất, và lúc đó bạn thường đang làm gì?',
  },
  {
    id: 'prompt-ldr-08',
    category: 'ldr',
    en: 'If you could send a tiny care package through the screen tonight, what three things would be inside?',
    vi: 'Nếu tối nay có thể gửi một hộp quà nhỏ xuyên qua màn hình, bạn sẽ đặt ba món gì vào trong?',
  },
  {
    id: 'prompt-ldr-09',
    category: 'ldr',
    en: 'What is one photo or voice note from me that you go back to whenever the distance feels heavy?',
    vi: 'Tấm ảnh hay đoạn ghi âm nào của người ấy mà bạn hay mở lại mỗi khi khoảng cách khiến bạn thấy chênh vênh?',
  },
  {
    id: 'prompt-ldr-10',
    category: 'ldr',
    en: 'How does our time-zone rhythm make our mornings and goodnights feel uniquely ours?',
    vi: 'Sự chênh lệch múi giờ hay nhịp sống riêng khiến những lời chào buổi sáng và chúc ngủ ngon của hai đứa đặc biệt ra sao?',
  },
  {
    id: 'prompt-ldr-11',
    category: 'ldr',
    en: 'What place in your town do you most want to show me in person on my next visit?',
    vi: 'Góc phố hay quán quen nào ở nơi bạn sống mà bạn muốn dẫn người ấy đi nhất trong chuyến thăm tới?',
  },
  {
    id: 'prompt-ldr-12',
    category: 'ldr',
    en: 'What has long distance made you appreciate more deeply about our communication?',
    vi: 'Khoảng cách địa lý đã khiến bạn trân trọng điều gì hơn ở cách hai đứa mình trò chuyện và lắng nghe nhau?',
  },
  {
    id: 'prompt-ldr-13',
    category: 'ldr',
    en: 'Describe the airport or train-station hug you are picturing for our next reunion.',
    vi: 'Mô tả cái ôm ở sân bay hay nhà ga mà bạn đang hình dung cho ngày hai đứa hội ngộ sắp tới.',
  },
  {
    id: 'prompt-ldr-14',
    category: 'ldr',
    en: 'What quiet morning routine do you dream of sharing once we finally close the distance?',
    vi: 'Buổi sáng bình yên thế nào mà bạn hằng mơ ước hai đứa sẽ có cùng nhau khi không còn yêu xa nữa?',
  },
  {
    id: 'prompt-ldr-15',
    category: 'ldr',
    en: 'Tell me about one local café, dish, or street corner you wish we could teleport to together today.',
    vi: 'Kể về một quán cà phê, món ăn hay góc phố chỗ bạn mà bạn ước hai đứa có thể cùng ngồi ngay hôm nay.',
  },
  {
    id: 'prompt-ldr-16',
    category: 'ldr',
    en: 'What reassurance means the most to you on nights when we cannot talk as long as we hoped?',
    vi: 'Lời nhắn nhủ hay sự trấn an nào có ý nghĩa nhất với bạn vào những tối hai đứa không thể gọi lâu như mong muốn?',
  },
  {
    id: 'prompt-ldr-17',
    category: 'ldr',
    en: 'If we could fall asleep on a call tonight, what story or memory would you want to hear?',
    vi: 'Nếu tối nay hai đứa gọi điện cho đến lúc ngủ quên, bạn muốn nghe kể câu chuyện hay kỷ niệm nào?',
  },
  {
    id: 'prompt-ldr-18',
    category: 'ldr',
    en: 'Write a short note for future-us to read on the evening we finally unpack in the same home.',
    vi: 'Viết một lời nhắn ngắn để hai đứa trong tương lai đọc lại vào buổi tối cuối cùng cũng dọn về chung một mái nhà.',
  },
];

export function getPromptById(id: string): CouplePrompt | undefined {
  return COUPLE_PROMPTS.find((p) => p.id === id);
}

export function getPromptText(prompt: CouplePrompt, locale?: string): string {
  return locale?.toLowerCase().startsWith('vi') ? prompt.vi : prompt.en;
}

/**
 * Deterministically pick today's couple prompt based on a calendar date string (YYYY-MM-DD).
 * Both partners looking at the app on the same date will receive the exact same prompt,
 * without needing any network calls or server-side coordination.
 */
export function getDailyPrompt(dateStr?: string): CouplePrompt {
  const d = dateStr || new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < d.length; i++) {
    hash = (hash * 31 + d.charCodeAt(i)) >>> 0;
  }
  const index = hash % COUPLE_PROMPTS.length;
  return COUPLE_PROMPTS[index]!;
}

/**
 * Get a random prompt, optionally avoiding the current one and optionally filtered by category.
 */
export function getRandomPrompt(options?: {
  excludeId?: string;
  category?: PromptCategory;
}): CouplePrompt {
  let pool = COUPLE_PROMPTS;
  if (options?.category) {
    pool = pool.filter((p) => p.category === options.category);
  }
  if (pool.length === 0) {
    pool = COUPLE_PROMPTS;
  }
  if (options?.excludeId && pool.length > 1) {
    const filtered = pool.filter((p) => p.id !== options.excludeId);
    if (filtered.length > 0) {
      pool = filtered;
    }
  }
  const index = Math.floor(Math.random() * pool.length);
  return pool[index]!;
}

export function getPromptsByCategory(category: PromptCategory): CouplePrompt[] {
  return COUPLE_PROMPTS.filter((p) => p.category === category);
}
