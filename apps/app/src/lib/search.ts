/** Accent- and case-insensitive matching (so "da lat" finds "Đà Lạt"). */
export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** Every query word must appear somewhere in the text. */
export function matches(haystack: string, query: string): boolean {
  const h = normalizeForSearch(haystack);
  return normalizeForSearch(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => h.includes(w));
}
