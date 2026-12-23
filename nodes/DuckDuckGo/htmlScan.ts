/** Steps shared by the scans that read HTML as text, without a parser. */

export const isSpace = (c: string) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';

/**
 * Index of the '>' that ends the tag whose name ends just before `from`, or
 * -1. A '>' inside a quoted attribute value does not end the tag.
 */
export function findTagEnd(s: string, from: number): number {
  let j = from;
  while (j < s.length) {
    const c = s[j];
    if (c === '>') return j;
    j++;
    if (c !== '=') continue;
    while (j < s.length && isSpace(s[j])) j++;
    const quote = s[j];
    if (quote === '"' || quote === "'") {
      const close = s.indexOf(quote, j + 1);
      if (close === -1) return -1;
      j = close + 1;
    }
  }
  return -1;
}
