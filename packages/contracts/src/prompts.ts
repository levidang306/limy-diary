import { z } from 'zod';

export const promptCategorySchema = z.enum(['daily', 'memory', 'gratitude', 'deep', 'fun']);
export type PromptCategory = z.infer<typeof promptCategorySchema>;

export const couplePromptSchema = z.object({
  id: z.string(),
  category: promptCategorySchema,
  en: z.string().min(1),
  vi: z.string().min(1),
});
export type CouplePrompt = z.infer<typeof couplePromptSchema>;

export const COUPLE_PROMPTS: readonly CouplePrompt[] = [
  // --- Daily check-ins ---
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

  // --- Memories ---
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

  // --- Gratitude ---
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

  // --- Deep connection ---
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

  // --- Fun & playful ---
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
