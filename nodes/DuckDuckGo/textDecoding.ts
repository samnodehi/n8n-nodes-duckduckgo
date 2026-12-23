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

const CHARSET = /charset\s*=\s*["']?\s*([^\s"';,]+)/i;

/** The label in the first <meta> that declares an encoding. One that only mentions "charset=" in a description does not. */
function labelFromMeta(head: string): string | undefined {
  for (const [, tag] of head.matchAll(/<meta\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    const attributes = new Map<string, string>();
    for (const [, name, value] of tag.matchAll(/([^\s=/"'>]+)\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/g)) {
      attributes.set(name.toLowerCase(), value.replace(/^["']|["']$/g, '').trim());
    }
    const label =
      attributes.get('charset') ??
      (attributes.get('http-equiv')?.toLowerCase() === 'content-type' ? attributes.get('content')?.match(CHARSET)?.[1] : undefined);
    // <meta charset=gbk/>: without quotes the slash is taken for a part of the value
    if (label) return label.replace(/\/+$/, '');
  }
  return undefined;
}

/** The encoding an HTML or XML document names in its first lines. */
function encodingFromDocument(bytes: Buffer, html: boolean): string | undefined {
  const head = bytes.toString('latin1', 0, DECLARATION_BYTES).replace(/<!--[\s\S]*?-->/g, '');
  const encoding = encodingFor(
    head.match(/^\s*<\?xml\b[^>]*\bencoding\s*=\s*["']([^"']+)/i)?.[1] ?? (html ? labelFromMeta(head) : undefined),
  );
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
 * One difference: a body that is valid UTF-8 is read as UTF-8 when the document
 * itself names another encoding, or when the name is `iso-8859-1` or
 * `windows-1252`, which servers also send without knowing the file. Text in
 * those encodings is practically never valid UTF-8 by chance; ISO-2022-JP is,
 * always, because it is written in ASCII bytes.
 *
 * @param options.html The body is an HTML page, so a <meta> in it counts. In a text file it is only text.
 * @param options.cut The bytes end at the size limit and not at the end of the page.
 */
export function decodeBody(bytes: Buffer, contentType: unknown, options: { html: boolean; cut?: boolean }): string {
  const cut = options.cut ?? false;
  const certain = encodingFromBom(bytes) ?? encodingFor(String(contentType ?? '').match(CHARSET)?.[1]);
  const encoding = certain ?? encodingFromDocument(bytes, options.html) ?? 'utf-8';

  if (encoding === 'windows-1252' || (!certain && encoding !== 'iso-2022-jp')) {
    const text = strictUtf8(bytes, cut);
    if (text !== undefined) return text;
  }
  return decodeAs(encoding, bytes, cut);
}
