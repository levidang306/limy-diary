import { z } from 'zod';

export const resurfacedMemoryKindSchema = z.enum(['year', 'month']);
export type ResurfacedMemoryKind = z.infer<typeof resurfacedMemoryKindSchema>;

export interface ResurfacedMemory<T extends { id: string; occurredOn: string }> {
  entry: T;
  yearsAgo: number;
  monthsAgo?: number;
  kind: ResurfacedMemoryKind;
}

/**
 * Finds entries written on this day in past years (or milestone months for newer couples).
 * 100% computed on-device; keeps memory resurfacing private and E2EE-compliant.
 */
export function findOnThisDayEntries<T extends { id: string; occurredOn: string }>(
  entries: readonly T[],
  currentDateStr = new Date().toISOString().slice(0, 10),
): ResurfacedMemory<T>[] {
  const parts = currentDateStr.split('-').map(Number);
  const cy = parts[0];
  const cm = parts[1];
  const cd = parts[2];
  if (!cy || !cm || !cd) return [];

  const annual: ResurfacedMemory<T>[] = [];
  const monthly: ResurfacedMemory<T>[] = [];

  for (const e of entries) {
    if (!e.occurredOn || e.occurredOn >= currentDateStr) continue;
    const eParts = e.occurredOn.split('-').map(Number);
    const ey = eParts[0];
    const em = eParts[1];
    const ed = eParts[2];
    if (!ey || !em || !ed) continue;

    // Exact calendar month & day in a past year
    if (em === cm && ed === cd) {
      const years = cy - ey;
      if (years >= 1) {
        annual.push({ entry: e, yearsAgo: years, kind: 'year' });
      }
    } else if (ed === cd) {
      // Same day of month in prior months (for newer couples within the first year)
      const months = (cy - ey) * 12 + (cm - em);
      if (months >= 1 && months < 12) {
        monthly.push({ entry: e, yearsAgo: 0, monthsAgo: months, kind: 'month' });
      }
    }
  }

  if (annual.length > 0) {
    return annual.sort((a, b) => b.yearsAgo - a.yearsAgo);
  }
  return monthly.sort((a, b) => (b.monthsAgo ?? 0) - (a.monthsAgo ?? 0));
}

export interface CoupleMilestone {
  targetDays: number;
  daysRemaining: number;
  isToday: boolean;
  labelEn: string;
  labelVi: string;
}

export const MILESTONES: readonly { days: number; en: string; vi: string }[] = [
  { days: 100, en: '100 Days', vi: '100 Ngày' },
  { days: 200, en: '200 Days', vi: '200 Ngày' },
  { days: 300, en: '300 Days', vi: '300 Ngày' },
  { days: 365, en: '1 Year', vi: '1 Năm' },
  { days: 500, en: '500 Days', vi: '500 Ngày' },
  { days: 730, en: '2 Years', vi: '2 Năm' },
  { days: 1000, en: '1,000 Days', vi: '1.000 Ngày' },
  { days: 1095, en: '3 Years', vi: '3 Năm' },
  { days: 1460, en: '4 Years', vi: '4 Năm' },
  { days: 1825, en: '5 Years', vi: '5 Năm' },
  { days: 3650, en: '10 Years', vi: '10 Năm' },
];

/**
 * Calculates the next or current milestone based on total days together.
 */
export function getUpcomingMilestone(currentDays: number): CoupleMilestone | null {
  if (currentDays <= 0) return null;

  const todayMatch = MILESTONES.find((m) => m.days === currentDays);
  if (todayMatch) {
    return {
      targetDays: todayMatch.days,
      daysRemaining: 0,
      isToday: true,
      labelEn: todayMatch.en,
      labelVi: todayMatch.vi,
    };
  }

  const next = MILESTONES.find((m) => m.days > currentDays);
  if (!next) return null;

  return {
    targetDays: next.days,
    daysRemaining: next.days - currentDays,
    isToday: false,
    labelEn: next.en,
    labelVi: next.vi,
  };
}
