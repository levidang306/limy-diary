import { describe, expect, it } from 'vitest';

import { findOnThisDayEntries, getUpcomingMilestone } from './resurface.js';

describe('resurface & milestones', () => {
  it('finds annual On This Day memories', () => {
    const today = '2026-11-30';
    const entries = [
      { id: '1', occurredOn: '2025-11-30' },
      { id: '2', occurredOn: '2024-11-30' },
      { id: '3', occurredOn: '2026-11-30' }, // today - not past
      { id: '4', occurredOn: '2025-11-29' }, // different day
    ];

    const results = findOnThisDayEntries(entries, today);
    expect(results).toHaveLength(2);
    expect(results[0]?.entry.id).toBe('2'); // 2 years ago (sorted descending)
    expect(results[0]?.yearsAgo).toBe(2);
    expect(results[0]?.kind).toBe('year');

    expect(results[1]?.entry.id).toBe('1'); // 1 year ago
    expect(results[1]?.yearsAgo).toBe(1);
    expect(results[1]?.kind).toBe('year');
  });

  it('falls back to same day of prior months for couples under 1 year', () => {
    const today = '2026-11-30';
    const entries = [
      { id: 'm1', occurredOn: '2026-05-30' },
      { id: 'm2', occurredOn: '2026-08-30' },
      { id: 'other', occurredOn: '2026-08-15' },
    ];

    const results = findOnThisDayEntries(entries, today);
    expect(results).toHaveLength(2);
    expect(results[0]?.entry.id).toBe('m1'); // 6 months ago
    expect(results[0]?.monthsAgo).toBe(6);
    expect(results[0]?.kind).toBe('month');

    expect(results[1]?.entry.id).toBe('m2'); // 3 months ago
    expect(results[1]?.monthsAgo).toBe(3);
    expect(results[1]?.kind).toBe('month');
  });

  it('returns empty array if no past memories match', () => {
    const today = '2026-11-30';
    const entries = [
      { id: '1', occurredOn: '2026-11-20' },
      { id: '2', occurredOn: '2026-11-25' },
    ];
    expect(findOnThisDayEntries(entries, today)).toEqual([]);
  });

  it('detects milestone day itself', () => {
    const m100 = getUpcomingMilestone(100);
    expect(m100).not.toBeNull();
    expect(m100?.isToday).toBe(true);
    expect(m100?.daysRemaining).toBe(0);
    expect(m100?.targetDays).toBe(100);
    expect(m100?.labelEn).toBe('100 Days');
    expect(m100?.labelVi).toBe('100 Ngày');

    const m365 = getUpcomingMilestone(365);
    expect(m365?.isToday).toBe(true);
    expect(m365?.labelEn).toBe('1 Year');
    expect(m365?.labelVi).toBe('1 Năm');
  });

  it('calculates remaining days to upcoming milestone', () => {
    const near100 = getUpcomingMilestone(92);
    expect(near100?.isToday).toBe(false);
    expect(near100?.targetDays).toBe(100);
    expect(near100?.daysRemaining).toBe(8);

    const nearYear = getUpcomingMilestone(350);
    expect(nearYear?.isToday).toBe(false);
    expect(nearYear?.targetDays).toBe(365);
    expect(nearYear?.daysRemaining).toBe(15);
    expect(nearYear?.labelEn).toBe('1 Year');
  });

  it('handles negative or beyond range days gracefully', () => {
    expect(getUpcomingMilestone(0)).toBeNull();
    expect(getUpcomingMilestone(-5)).toBeNull();
    expect(getUpcomingMilestone(10000)).toBeNull();
  });
});
