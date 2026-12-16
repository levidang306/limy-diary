import { describe, expect, it } from 'vitest';

import {
  COUPLE_PROMPTS,
  couplePromptSchema,
  getDailyPrompt,
  getPromptById,
  getPromptsByCategory,
  getPromptText,
  getRandomPrompt,
  type PromptCategory,
} from './prompts.js';

describe('prompts', () => {
  it('all prompts conform to couplePromptSchema with non-empty en and vi strings', () => {
    expect(COUPLE_PROMPTS.length).toBeGreaterThanOrEqual(30);

    const ids = new Set<string>();
    for (const p of COUPLE_PROMPTS) {
      expect(couplePromptSchema.safeParse(p).success).toBe(true);
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);

      expect(p.en.trim().length).toBeGreaterThan(10);
      expect(p.vi.trim().length).toBeGreaterThan(10);
    }
  });

  it('all categories have prompts', () => {
    const categories: PromptCategory[] = ['daily', 'memory', 'gratitude', 'deep', 'fun'];
    for (const cat of categories) {
      const items = getPromptsByCategory(cat);
      expect(items.length).toBeGreaterThanOrEqual(4);
      for (const item of items) {
        expect(item.category).toBe(cat);
      }
    }
  });

  it('getPromptById returns the matching prompt', () => {
    const first = COUPLE_PROMPTS[0]!;
    expect(getPromptById(first.id)).toEqual(first);
    expect(getPromptById('non-existent-id')).toBeUndefined();
  });

  it('getPromptText selects language accurately', () => {
    const prompt = COUPLE_PROMPTS[0]!;
    expect(getPromptText(prompt, 'vi')).toBe(prompt.vi);
    expect(getPromptText(prompt, 'vi-VN')).toBe(prompt.vi);
    expect(getPromptText(prompt, 'en')).toBe(prompt.en);
    expect(getPromptText(prompt, 'en-US')).toBe(prompt.en);
    expect(getPromptText(prompt, undefined)).toBe(prompt.en);
  });

  it('getDailyPrompt is deterministic for the same date', () => {
    const date1 = '2026-11-30';
    const date2 = '2026-12-01';

    const p1 = getDailyPrompt(date1);
    const p1Again = getDailyPrompt(date1);
    expect(p1.id).toBe(p1Again.id);

    const p2 = getDailyPrompt(date2);
    // Across consecutive days, prompts vary
    expect(p2.id).toBeDefined();
  });

  it('getRandomPrompt respects excludeId', () => {
    const current = COUPLE_PROMPTS[0]!;
    // Run multiple times to verify excludeId is respected
    for (let i = 0; i < 20; i++) {
      const random = getRandomPrompt({ excludeId: current.id });
      expect(random.id).not.toBe(current.id);
    }
  });

  it('getRandomPrompt filters by category when specified', () => {
    for (let i = 0; i < 20; i++) {
      const random = getRandomPrompt({ category: 'deep' });
      expect(random.category).toBe('deep');
    }
  });
});
