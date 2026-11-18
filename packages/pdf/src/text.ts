/** Minimal text measuring interface (pdf-lib's PDFFont satisfies it). */
export interface Measurer {
  widthOfTextAtSize(text: string, size: number): number;
}

/**
 * Keep only characters the font can draw (emoji and rare symbols would print as boxes).
 * Text is NFC-normalized first so Vietnamese uses precomposed letters the fonts contain.
 */
export function sanitize(text: string, charset: ReadonlySet<number>): string {
  let out = '';
  for (const ch of text.normalize('NFC')) {
    const cp = ch.codePointAt(0)!;
    if (ch === '\n') out += ch;
    else if (ch === '\t' || ch === ' ') out += ' ';
    else if (charset.has(cp)) out += ch;
  }
  return out.replace(/[ ]{2,}/g, ' ');
}

/**
 * Greedy word wrap. Paragraphs (\n) are kept; blank lines become empty strings;
 * a word wider than the line is broken by characters.
 */
export function wrapText(text: string, font: Measurer, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  const width = (s: string) => font.widthOfTextAtSize(s, size);
  for (const para of text.replace(/\r\n?/g, '\n').split('\n')) {
    const words = para.split(' ').filter((w) => w.length > 0);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (width(candidate) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      if (width(word) <= maxWidth) {
        line = word;
        continue;
      }
      // Break an over-long word (URLs, long names without spaces).
      let chunk = '';
      for (const ch of word) {
        if (width(chunk + ch) > maxWidth && chunk) {
          lines.push(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      line = chunk;
    }
    lines.push(line);
  }
  // Drop trailing blank lines.
  while (lines.length > 1 && lines.at(-1) === '') lines.pop();
  return lines;
}
