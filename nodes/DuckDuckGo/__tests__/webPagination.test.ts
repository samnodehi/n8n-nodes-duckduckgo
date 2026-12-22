/**
 * Web Search asks for further result pages when more results are wanted than
 * one page holds. The page's own "Next" form says where the next one is; the
 * field names and the offsets (10, then 25) are those of live pages.
 */

jest.mock('axios');
jest.mock('n8n-workflow', () => ({
  ...jest.requireActual('n8n-workflow'),
  sleep: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../fallbackSearch');

import axios from 'axios';
import { sleep } from 'n8n-workflow';
import { directWebSearch } from '../directSearch';
import { DuckDuckGo } from '../DuckDuckGo.node';
import { clearCache } from '../cache';
import { resetChallengeCooldown } from '../challengeCooldown';
import { TEST_NODE } from './testNode';

const mockedAxios = axios as jest.Mocked<typeof axios>;

const CHALLENGE_HTML = '<div id="anomaly-modal">Please complete the following challenge</div>';

const block = (n: number, host = 'example.com') => `
<div class="result results_links results_links_deep web-result">
  <h2 class="result__title"><a class="result__a" href="https://${host}/${n}">Result ${n}</a></h2>
  <a class="result__snippet" href="https://${host}/${n}">Snippet ${n}</a>
</div>`;

const navForm = (label: string, s: number) => `
<div class="nav-link">
  <form action="/html/" method="post">
    <input type="submit" class='btn btn--alt' value="${label}" />
    <input type="hidden" name="q" value="something &quot;else&quot;" />
    <input type="hidden" name="s" value="${s}" />
    <input type="hidden" name="nextParams" value="" />
    <input type="hidden" name="v" value="l" />
    <input type="hidden" name="o" value="json" />
    <input type="hidden" name="dc" value="${s + 1}" />
    <input type="hidden" name="api" value="d.js" />
    <input type="hidden" name="vqd" value="4-123" />
    <input name="kl" value="xx-xx" type="hidden" />
  </form>
</div>`;

/** A results page holding results `from`..`to`, with the forms a live page has. */
const page = (from: number, to: number, forms: { previous?: number; next?: number } = {}, host?: string) => ({
  status: 200,
  data: `<html><body><form id="search_form" action="/html/"><input type="text" name="q" value="x" /></form><div id="links">
${Array.from({ length: to - from + 1 }, (_, i) => block(from + i, host)).join('')}
</div>
${forms.previous !== undefined ? navForm('Previous', forms.previous) : ''}
${forms.next !== undefined ? navForm('Next', forms.next) : ''}
${'<!-- padding -->'.repeat(80)}</body></html>`,
});

const bodies = () => (mockedAxios.post as jest.Mock).mock.calls.map((call) => call[1] as URLSearchParams);

const serve = (...pages: Array<{ status: number; data: string }>) => {
  mockedAxios.post = jest.fn();
  for (const p of pages) (mockedAxios.post as jest.Mock).mockResolvedValueOnce(p);
};

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  resetChallengeCooldown();
});

describe('directWebSearch and the Next form', () => {
  it('names the next page from the form', async () => {
    serve(page(1, 3, { next: 10 }));

    const { nextPage } = await directWebSearch(TEST_NODE, 'q');

    expect(nextPage).toEqual({
      offset: 10,
      vqd: '4-123',
      fields: { s: '10', nextParams: '', v: 'l', o: 'json', dc: '11', api: 'd.js', vqd: '4-123' },
    });
  });

  it('takes the form that moves forward, not the Previous one', async () => {
    serve(page(1, 3, { next: 10 }), page(4, 6, { previous: 0, next: 25 }), page(7, 9, { previous: 10 }));

    const first = await directWebSearch(TEST_NODE, 'q');
    const second = await directWebSearch(TEST_NODE, 'q', { nextPage: first.nextPage });
    const third = await directWebSearch(TEST_NODE, 'q', { nextPage: second.nextPage });

    expect(second.nextPage?.offset).toBe(25);
    expect(third.nextPage).toBeUndefined();
  });

  it('sends the form fields with its own query, region, safe search and period', async () => {
    serve(page(1, 3, { next: 10 }), page(4, 6));

    const options = { locale: 'uk-en', safeSearch: 'strict', time: 'w' };
    const first = await directWebSearch(TEST_NODE, 'a & "b"', options);
    await directWebSearch(TEST_NODE, 'a & "b"', { ...options, nextPage: first.nextPage });

    expect(Object.fromEntries(bodies()[1])).toEqual({
      s: '10', nextParams: '', v: 'l', o: 'json', dc: '11', api: 'd.js', vqd: '4-123',
      q: 'a & "b"', kl: 'uk-en', kp: '1', df: 'w',
    });
    expect(bodies()[0].get('b')).toBe('');
    expect(bodies()[0].has('s')).toBe(false);
  });
});

describe('Web Search with more than one page', () => {
  let addExecutionHints: jest.Mock;
  let warn: jest.Mock;

  const run = async (webSearchOptions: Record<string, unknown>, enableCache = false) => {
    const context = {
      getInputData: () => [{ json: {} }],
      getNode: () => TEST_NODE,
      continueOnFail: () => false,
      logger: { debug: jest.fn(), info: jest.fn(), warn, error: jest.fn() },
      addExecutionHints,
      helpers: {
        returnJsonArray: (items: any[]) => items.map((json: any, item: number) => ({ json, pairedItem: { item } })),
      },
      getNodeParameter: (name: string, _i: number, fallback?: unknown) => {
        if (name === 'operation') return 'search';
        if (name === 'query') return 'q';
        if (name === 'webSearchOptions') return webSearchOptions;
        if (name === 'cacheSettings') return { enableCache, cacheTTL: 300 };
        if (name === 'errorHandling') return 'continueOnFail';
        if (name === 'debugMode') return false;
        return fallback;
      },
    };
    const out = await (new DuckDuckGo().execute as any).call(context);
    return out[0].map((item: any) => item.json.url as string);
  };

  const urls = (from: number, to: number, host = 'example.com') =>
    Array.from({ length: to - from + 1 }, (_, i) => `https://${host}/${from + i}`);

  beforeEach(() => {
    addExecutionHints = jest.fn();
    warn = jest.fn();
  });

  it('stays at one request for ten results, even when the page holds fewer', async () => {
    serve(page(1, 9, { next: 10 }));

    expect(await run({ maxResults: 10 })).toHaveLength(9);
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
  });

  it('follows the pages until enough results are held, dropping repeats', async () => {
    serve(page(1, 10, { next: 10 }), page(11, 24, { previous: 0, next: 25 }), page(20, 34, { previous: 10, next: 40 }));

    expect(await run({ maxResults: 30 })).toEqual(urls(1, 30));
    expect(mockedAxios.post).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(addExecutionHints).not.toHaveBeenCalled();
  });

  it('says nothing when DuckDuckGo has no further page', async () => {
    serve(page(1, 10, { next: 10 }), page(11, 14, { previous: 0 }));

    expect(await run({ maxResults: 30 })).toHaveLength(14);
    expect(addExecutionHints).not.toHaveBeenCalled();
  });

  it('keeps what it has and says why when a later page is a challenge, and does not cache it', async () => {
    serve(page(1, 10, { next: 10 }), { status: 202, data: CHALLENGE_HTML });

    expect(await run({ maxResults: 30 }, true)).toEqual(urls(1, 10));
    expect(addExecutionHints).toHaveBeenCalledWith(expect.objectContaining({ type: 'warning' }));
    expect(warn.mock.calls[0][0]).toContain('Asked DuckDuckGo for 30 web results and returned 10');

    resetChallengeCooldown();
    serve(page(1, 10, { next: 10 }), page(11, 30));
    expect(await run({ maxResults: 30 }, true)).toHaveLength(30);
  });

  it('stops after five pages and repeats the warning from the cache', async () => {
    serve(...[0, 1, 2, 3, 4].map((i) => page(i * 10 + 1, i * 10 + 10, { next: (i + 1) * 15 })));

    expect(await run({ maxResults: 100 }, true)).toHaveLength(50);
    expect(mockedAxios.post).toHaveBeenCalledTimes(5);

    expect(await run({ maxResults: 100 }, true)).toHaveLength(50);
    expect(mockedAxios.post).toHaveBeenCalledTimes(5);
    expect(addExecutionHints).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[1][0]).toContain('5 pages');
  });

  it('pages on until enough results survive the ranking rules', async () => {
    const rankingRules = { rule: [{ effect: 'discard', match: 'domain', value: 'blocked.com' }] };
    serve(page(1, 10, { next: 10 }), page(11, 20, { next: 25 }, 'blocked.com'), page(21, 30));

    expect(await run({ maxResults: 15, rankingRules })).toEqual([...urls(1, 10), ...urls(21, 25)]);
    expect(mockedAxios.post).toHaveBeenCalledTimes(3);
  });

  it('counts the raw output as it is in the warning', async () => {
    const rankingRules = { rule: [{ effect: 'discard', match: 'domain', value: 'blocked.com' }] };
    serve(page(1, 10, { next: 10 }, 'blocked.com'), { status: 202, data: CHALLENGE_HTML });

    await run({ maxResults: 30, rankingRules, returnRawResults: true });

    expect(warn.mock.calls[0][0]).toContain('returned 10:');
  });

  it('does not serve a list cached without rules to a search with rules', async () => {
    serve(page(1, 10));
    await run({ maxResults: 10 }, true);

    serve(page(1, 10));
    await run({ maxResults: 10, rankingRules: { rule: [{ effect: 'discard', match: 'domain', value: 'blocked.com' }] } }, true);

    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
  });
});
