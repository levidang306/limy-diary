/**
 * Dependency-free UTF-8 codec. react-native-libsodium has no `from_string`, and we don't want
 * correctness of ciphertext to depend on each JS engine's TextEncoder/TextDecoder support.
 */
export function utf8Encode(input: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let cp = input.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd; // lone surrogate → U+FFFD (matches TextEncoder)
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 63),
        0x80 | ((cp >> 6) & 63),
        0x80 | (cp & 63),
      );
  }
  return Uint8Array.from(out);
}

/** Strict decoder: throws on malformed UTF-8 (authenticated plaintext should never be malformed). */
export function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  const cont = (k: number): number => {
    const b = bytes[i + k];
    if (b === undefined || (b & 0xc0) !== 0x80) throw new Error('malformed UTF-8');
    return b & 63;
  };
  while (i < bytes.length) {
    const b = bytes[i]!;
    let cp: number;
    if (b < 0x80) {
      cp = b;
      i += 1;
    } else if (b >= 0xc2 && b < 0xe0) {
      cp = ((b & 31) << 6) | cont(1);
      i += 2;
    } else if (b >= 0xe0 && b < 0xf0) {
      cp = ((b & 15) << 12) | (cont(1) << 6) | cont(2);
      if (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff)) throw new Error('malformed UTF-8');
      i += 3;
    } else if (b >= 0xf0 && b < 0xf5) {
      cp = ((b & 7) << 18) | (cont(1) << 12) | (cont(2) << 6) | cont(3);
      if (cp < 0x10000 || cp > 0x10ffff) throw new Error('malformed UTF-8');
      i += 4;
    } else {
      throw new Error('malformed UTF-8');
    }
    if (cp >= 0x10000) {
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
    } else {
      out += String.fromCharCode(cp);
    }
  }
  return out;
}
