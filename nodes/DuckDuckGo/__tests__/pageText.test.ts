/** Encodings and text files, through fetchPageContent with the download mocked. */

import { Readable } from 'stream';

jest.mock('axios');
import axios from 'axios';
import { fetchPageContent } from '../pageContent';
import { decodeBody } from '../textDecoding';

const mockedAxios = axios as jest.Mocked<typeof axios>;

function serve(contentType: string | undefined, ...chunks: Array<Buffer | string>): void {
  mockedAxios.get = jest.fn().mockResolvedValue({
    status: 200,
    headers: contentType === undefined ? {} : { 'content-type': contentType },
    data: Readable.from(chunks.map((c) => (typeof c === 'string' ? Buffer.from(c) : c))),
  });
}

const hex = (s: string) => Buffer.from(s.replace(/\s/g, ''), 'hex');
const joined = (...parts: Array<Buffer | string>) =>
  Buffer.from(parts.map((p) => (typeof p === 'string' ? Buffer.from(p) : p).toString('hex')).join(''), 'hex');

// The same words as each encoding writes them
const PRIVET = hex('cf f0 e8 e2 e5 f2'); // Privet, windows-1251
const NIHONGO = hex('93 fa 96 7b 8c ea'); // Nihongo, Shift_JIS
const ZHONGWEN = hex('d6 d0 ce c4'); // Zhongwen, GBK
const PRIVET_TEXT = '\u041f\u0440\u0438\u0432\u0435\u0442';
const NIHONGO_TEXT = '\u65e5\u672c\u8a9e';
const ZHONGWEN_TEXT = '\u4e2d\u6587';

describe('encodings', () => {
  it.each([
    ['the header', 'text/html; charset=windows-1251', joined('<p>', PRIVET, '</p>'), PRIVET_TEXT],
    ['a quoted header', 'text/html; charset="Shift_JIS"', joined('<p>', NIHONGO, '</p>'), NIHONGO_TEXT],
    ['<meta charset>', 'text/html', joined('<html><head><meta charset="gbk"></head><p>', ZHONGWEN, '</p>'), ZHONGWEN_TEXT],
    [
      '<meta http-equiv>',
      'text/html',
      joined('<meta http-equiv="Content-Type" content="text/html; charset=windows-1251"><p>', PRIVET, '</p>'),
      PRIVET_TEXT,
    ],
    ['the header before <meta>', 'text/html; charset=windows-1251', joined('<meta charset="gbk"><p>', PRIVET, '</p>'), PRIVET_TEXT],
    ['<meta> when the header names an unknown one', 'text/html; charset=none', joined('<meta charset="gbk"><p>', ZHONGWEN, '</p>'), ZHONGWEN_TEXT],
    ['no declaration', 'text/html', joined('<p>caf\u00e9</p>'), 'caf\u00e9'],
    ['an unknown declaration', 'text/html; charset=nonsense', joined('<p>caf\u00e9</p>'), 'caf\u00e9'],
    ['a declaration in a comment', 'text/html', joined('<!-- <meta charset="gbk"> --><p>caf\u00e9</p>'), 'caf\u00e9'],
    ['a UTF-8 mark over the header', 'text/html; charset=gbk', joined(hex('ef bb bf'), '<p>caf\u00e9</p>'), 'caf\u00e9'],
    ['a UTF-16 mark', 'text/html', joined(hex('ff fe'), Buffer.from('<p>caf\u00e9</p>', 'utf16le')), 'caf\u00e9'],
    ['UTF-8 declared as iso-8859-1', 'text/html; charset=iso-8859-1', joined('<p>caf\u00e9</p>'), 'caf\u00e9'],
    [
      'a description that mentions a charset, before the real one',
      'text/html',
      joined('<meta name="description" content="Fix charset=gbk errors"><meta data-charset="gbk"><meta charset="windows-1251"><p>', PRIVET, '</p>'),
      PRIVET_TEXT,
    ],
    ['a <meta> without quotes, closed with a slash', 'text/html', joined('<meta charset=windows-1251/><p>', PRIVET, '</p>'), PRIVET_TEXT],
    [
      'the same with http-equiv',
      'text/html',
      joined('<meta http-equiv=content-type content=text/html;charset=windows-1251/><p>', PRIVET, '</p>'),
      PRIVET_TEXT,
    ],
    ['UTF-8 that declares another encoding', 'text/html', joined('<meta charset="gbk"><p>caf\u00e9</p>'), 'caf\u00e9'],
    ['ISO-2022-JP', 'text/html', joined('<meta charset="iso-2022-jp"><p>', hex('1b 24 42 46 7c 4b 5c 38 6c 1b 28 42'), '</p>'), NIHONGO_TEXT],
    ['utf-16 claimed in ASCII', 'text/html', joined('<meta charset="utf-16"><p>caf\u00e9</p>'), 'caf\u00e9'],
  ])('%s', async (_name, type, body, text) => {
    serve(type, body);
    expect((await fetchPageContent('https://example.com/')).content).toBe(text);
  });

  it('reads the quotes and dashes of windows-1252, also under the name iso-8859-1', () => {
    const bytes = hex('93 48 69 94 20 96 20 80 35 20 e9 81');
    expect(decodeBody(bytes, 'text/html; charset=iso-8859-1', { html: true })).toBe('\u201cHi\u201d \u2013 \u20ac5 \u00e9\x81');
    expect(decodeBody(bytes, 'text/html; charset=windows-1252', { html: true })).toBe('\u201cHi\u201d \u2013 \u20ac5 \u00e9\x81');
  });

  it('reads the encoding an XML file names', () => {
    expect(decodeBody(joined('<?xml version="1.0" encoding="windows-1251"?><t>', PRIVET, '</t>'), 'application/xml', { html: false })).toContain(PRIVET_TEXT);
  });

  it('reads a character split between two chunks', async () => {
    serve('text/html; charset=shift_jis', joined('<p>', NIHONGO.subarray(0, 3) as Buffer), joined(NIHONGO.subarray(3) as Buffer, '</p>'));
    expect((await fetchPageContent('https://example.com/')).content).toBe(NIHONGO_TEXT);
  });

  it.each(['utf-8', 'iso-8859-1'])('drops a character cut in half at the size limit (%s)', async (charset) => {
    serve(`text/plain; charset=${charset}`, 'abc\u20ac\u20ac');
    const result = await fetchPageContent('https://example.com/', { maxBytes: 7 });
    expect(result).toMatchObject({ content: 'abc\u20ac', truncated: true });
  });
});

describe('text files', () => {
  const MARKDOWN = '# Title\n\n- a <b> & &amp; c\n    - nested\n\n```\nif (a < b) {\n\treturn;\n}\n```\n';

  it.each([
    'text/plain',
    'text/markdown; charset=UTF-8',
    'text/csv',
    'application/json',
    'application/ld+json',
    'application/rss+xml',
    'application/x-yaml',
  ])('returns %s unchanged', async (type) => {
    serve(type, MARKDOWN);
    expect(await fetchPageContent('https://example.com/README.md')).toEqual({
      content: MARKDOWN,
      truncated: false,
      length: MARKDOWN.length,
    });
  });

  it.each(['image/svg+xml', 'application/octet-stream', 'application/zip'])('refuses %s', async (type) => {
    serve(type, MARKDOWN);
    const result = await fetchPageContent('https://example.com/file');
    expect(result).toMatchObject({ content: '', error: `Unsupported content type: ${type}` });
  });

  it('does not take a <meta> the text mentions for its encoding', async () => {
    const text = 'Use `<meta charset="gbk">` for caf\u00e9 ' + PRIVET_TEXT;
    serve('text/markdown', text);
    expect((await fetchPageContent('https://example.com/README.md')).content).toBe(text);
  });

  it('reads the encoding of an HTML page that is sent as text/plain', async () => {
    serve('text/plain', joined('<html><head><meta charset="gbk"></head><body><p>', ZHONGWEN, '</p></body></html>'));
    expect((await fetchPageContent('https://example.com/')).content).toBe(ZHONGWEN_TEXT);
  });

  it('is not slowed down by a row of comments', async () => {
    const text = '<!---->'.repeat(280) + 'x';
    serve('text/plain', text);
    const began = Date.now();
    expect((await fetchPageContent('https://example.com/')).content).toBe(text.slice(0, 2000));
    expect(Date.now() - began).toBeLessThan(2000);
  });

  it('reads an HTML page that is sent as text/plain as a page', async () => {
    serve('text/plain', '\n<!-- c -->\n<!DOCTYPE html><html><body><p>Hello</p></body></html>');
    expect((await fetchPageContent('https://example.com/')).content).toBe('Hello');
  });

  it('refuses binary data that is sent as text', async () => {
    serve('text/plain', Buffer.from([0x50, 0x4b, 3, 4, 0, 0, 1]));
    expect(await fetchPageContent('https://example.com/')).toMatchObject({
      content: '',
      error: 'The file is not text, although its type is text/plain',
    });
  });

  it('gives pieces that put together are the file', async () => {
    let start: number | undefined = 0;
    let whole = '';
    for (let n = 0; start !== undefined && n < 50; n++) {
      serve('text/markdown', MARKDOWN);
      const piece = await fetchPageContent('https://example.com/README.md', { maxLength: 12, start });
      whole += piece.truncated ? piece.content.replace(/\u2026$/, '') : piece.content;
      start = piece.nextStart;
    }
    expect(whole).toBe(MARKDOWN);
  });

  it('says when the start is past the end', async () => {
    serve('text/plain', 'short');
    expect((await fetchPageContent('https://example.com/', { start: 9 })).error).toContain('past the end');
  });
});
