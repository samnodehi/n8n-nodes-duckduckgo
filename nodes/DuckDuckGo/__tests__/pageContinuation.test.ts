/**
 * Reading a long page in pieces: Extract Page Content takes a Start Character
 * and says where the next piece begins.
 */

jest.mock('../pageContent', () => ({
  ...jest.requireActual('../pageContent'),
  fetchPageContent: jest.fn(),
}));

import { extractFromHtml, fetchPageContent } from '../pageContent';
import { DuckDuckGo } from '../DuckDuckGo.node';
import { TEST_NODE } from './testNode';

const mockedFetch = fetchPageContent as jest.MockedFunction<typeof fetchPageContent>;

// Emoji are surrogate pairs: a cut between the halves would corrupt both pieces.
const sentence = (i: number) => `Paragraph ${i} talks about bicycles 🚲🚲 and the roads they use.`;
const HTML = `<html><head><title>Bikes</title></head><body><main>${
  Array.from({ length: 30 }, (_, i) => `<p>${sentence(i)}</p>`).join('')
}<p>${'🚲'.repeat(40)}</p></main></body></html>`;

/** Every piece of the page, following nextStart from the beginning. */
const pieces = (maxLength: number) => {
  const out: string[] = [];
  let start: number | undefined = 0;
  while (start !== undefined) {
    const piece = extractFromHtml(HTML, maxLength, { start });
    out.push(piece.content);
    if (piece.nextStart !== undefined) expect(piece.nextStart).toBeGreaterThan(start);
    start = piece.nextStart;
  }
  return out;
};

const withoutSpace = (text: string) => text.replace(/\s+/g, '');
const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe('extractFromHtml with a start', () => {
  const full = extractFromHtml(HTML, 0);

  it.each([1, 2, 7, 33, 100, 500])('loses nothing and splits no emoji in pieces of %i', (maxLength) => {
    const all = pieces(maxLength);

    // A piece that was cut ends in the ellipsis the node adds
    expect(withoutSpace(all.map((p) => p.replace(/…$/, '')).join(''))).toBe(withoutSpace(full.content));
    for (const piece of all) expect(piece).not.toMatch(loneSurrogate);
  });

  it('gives the length of the whole text and no next start at its end', () => {
    const piece = extractFromHtml(HTML, 0, { start: 100 });

    expect(piece.length).toBe(full.content.length);
    expect(piece.truncated).toBe(false);
    expect(piece.nextStart).toBeUndefined();
    expect(full.content.endsWith(piece.content)).toBe(true);
  });

  it('moves a start inside a surrogate pair back to the pair', () => {
    const inside = full.content.indexOf('🚲') + 1;

    expect(extractFromHtml(HTML, 0, { start: inside }).content.startsWith('🚲')).toBe(true);
  });
});

describe('the Start Character option', () => {
  const run = async (pageContentStart: unknown) => {
    const context = {
      getInputData: () => [{ json: {} }],
      getNode: () => TEST_NODE,
      continueOnFail: () => false,
      logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
      helpers: {
        returnJsonArray: (items: any[]) => items.map((json: any, item: number) => ({ json, pairedItem: { item } })),
      },
      getNodeParameter: (name: string, _i: number, fallback?: unknown) => {
        if (name === 'operation') return 'extractContent';
        if (name === 'url') return 'https://example.com';
        if (name === 'extractOptions') return pageContentStart === undefined ? {} : { pageContentStart };
        if (name === 'errorHandling') return 'continueOnFail';
        if (name === 'debugMode') return false;
        return fallback;
      },
    };
    const out = await (new DuckDuckGo().execute as any).call(context);
    return out[0][0].json;
  };

  beforeEach(() => {
    mockedFetch.mockReset();
    mockedFetch.mockResolvedValue({ content: 'piece…', truncated: true, length: 5000, nextStart: 4000 });
  });

  it('passes the start on and reports where the next piece begins', async () => {
    const json = await run('2000');

    expect(mockedFetch.mock.calls[0][1]).toMatchObject({ start: 2000 });
    expect(json).toMatchObject({ pageContentTruncated: true, pageContentNextStart: 4000, pageContentLength: 5000 });
  });

  it.each([undefined, 0, ''])('reads from the beginning for %p', async (value) => {
    await run(value);

    expect(mockedFetch.mock.calls[0][1]).not.toHaveProperty('start');
  });

  it.each([-1, 1.5, 'abc', '-3', true])('refuses %p without fetching', async (value) => {
    const json = await run(value);

    expect(json.success).toBe(false);
    expect(json.error).toContain('Start Character must be a whole number');
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('adds nothing to the output of a page that fits', async () => {
    mockedFetch.mockResolvedValue({ content: 'all of it', truncated: false, length: 9 });

    const json = await run(undefined);

    expect(json).toEqual({ url: 'https://example.com', content: 'all of it', sourceType: 'pageContent' });
  });
});
