/** Local calendar dates as YYYY-MM-DD strings (entry `occurredOn`). Never via toISOString (UTC shift!). */
export function toDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

export const today = () => toDay(new Date());

export function monthRange(year: number, month: number): { from: string; to: string } {
  return { from: toDay(new Date(year, month, 1)), to: toDay(new Date(year, month + 1, 0)) };
}

export function formatDay(
  day: string,
  locale = 'en',
  opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' },
) {
  return new Intl.DateTimeFormat(locale, opts).format(fromDay(day));
}

export function formatMonth(year: number, month: number, locale = 'en') {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    new Date(year, month, 1),
  );
}
