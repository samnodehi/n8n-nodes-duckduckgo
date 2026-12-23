/**
 * Turning the bytes of a fetched page into text. Not every page is UTF-8, and
 * reading one that is not as if it were replaces its letters with U+FFFD.
 */

import { TextDecoder } from 'util';

/** How far into a page its own encoding declaration is looked for. */
const DECLARATION_BYTES = 4096;

/** What windows-1252 has at 0x80-0x9F, where Latin-1 has control characters. The five unused bytes stay as they are. */
const WINDOWS_1252_HIGH =
  '\u20ac\x81\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\x8d\u017d\x8f' +
  '\x90\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\x9d\u017e\u0178';

/** The standard name for an encoding label, or undefined when this Node cannot decode it. */
function encodingFor(label: string | undefined): string | undefined {
  if (!label) return undefined;
  try {
    return new TextDecoder(label).encoding;
  } catch {
    return undefined;
  }
}

function encodingFromBom(bytes: Buffer): string | undefined {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  return undefined;
}

/** The encoding an HTML or XML document names in its first lines. */
function encodingFromDocument(bytes: Buffer): string | undefined {
  const head = bytes.toString('latin1', 0, DECLARATION_BYTES).replace(/<!--[\s\S]*?-->/g, '');
  const label =
    head.match(/^\s*<\?xml\b[^>]*\bencoding\s*=\s*["']([^"']+)/i)?.[1] ??
    head.match(/<meta\b[^>]*?\bcharset\s*=\s*["']?\s*([^\s"'/>;]+)/i)?.[1];
  const encoding = encodingFor(label);
  // The declaration was readable as ASCII, so it cannot be UTF-16
  return encoding?.startsWith('utf-16') ? 'utf-8' : encoding;
}

/** @types/node and this TypeScript version disagree on whether a Buffer is a Uint8Array; it is one. */
const view = (bytes: Buffer) => bytes as unknown as Uint8Array;

/** The text if the bytes are valid UTF-8, else undefined. `cut`: the last character may be incomplete. */
function strictUtf8(bytes: Buffer, cut: boolean): string | undefined {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(view(bytes), { stream: cut });
  } catch {
    return undefined;
  }
}

function decodeAs(encoding: string, bytes: Buffer, cut: boolean): string {
  if (encoding === 'windows-1252') {
    // Not TextDecoder: from 20.18.3 to 22.22.0 and up to 24.13.0 Node decodes
    // this one as Latin-1 (nodejs/node issue 56542), which loses quotes and dashes.
    return bytes.toString('latin1').replace(/[\x80-\x9f]/g, (c) => WINDOWS_1252_HIGH[c.charCodeAt(0) - 0x80]);
  }
  return new TextDecoder(encoding).decode(view(bytes), { stream: cut });
}

/**
 * Decode a page in the order browsers use: byte order mark, Content-Type
 * header, declaration in the document, and UTF-8 when none of them says.
 *
 * One difference: `iso-8859-1` and `windows-1252` are also what a server sends
 * without knowing the file, so a body that is valid UTF-8 is read as UTF-8.
 *
 * @param cut True when the bytes end at the size limit and not at the end of the page.
 */
export function decodeBody(bytes: Buffer, contentType: unknown, cut = false): string {
  const headerLabel = String(contentType ?? '').match(/charset\s*=\s*["']?\s*([^\s"';,]+)/i)?.[1];
  const bom = encodingFromBom(bytes);
  const encoding = bom ?? encodingFor(headerLabel) ?? encodingFromDocument(bytes) ?? 'utf-8';

  if (encoding === 'windows-1252') {
    const text = strictUtf8(bytes, cut);
    if (text !== undefined) return text;
  }
  return decodeAs(encoding, bytes, cut);
}
