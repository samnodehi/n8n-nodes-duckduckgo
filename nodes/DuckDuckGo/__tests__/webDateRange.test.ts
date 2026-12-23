/** The custom range of Web Search through the node: what is sent, on every page, and what is cached. */

jest.mock('axios');
jest.mock('n8n-workflow', () => ({ ...jest.requireActual('n8n-workflow'), sleep: jest.fn().mockResolvedValue(undefined) }));

import axios from 'axios';
import type { IExecuteFunctions } from 'n8n-workflow';
import { DuckDuckGo } from '../DuckDuckGo.node';
import { clearCache } from '../cache';
import { resetChallengeCooldown } from '../challengeCooldown';
import { TEST_NODE } from './testNode';

const mockedAxios = axios as jest.Mocked<typeof axios>;

const page = (from: number, next?: number) => `<html><body><div id="links">${Array.from({ length: 10 }, (_, i) => `
<div class="result results_links results_links_deep web-result">
  <h2 class="result__title"><a class="result__a" href="https://example.com/${from + i}">Title ${from + i}</a></h2>
  <a class="result__snippet" href="https://example.com/${from + i}">Snippet</a>
</div>`).join('')}</div>${
  next ? `<form action="/html/" method="post"><input type="hidden" name="s" value="${next}"><input type="hidden" name="nextParams" value=""><input name="vqd" value="4-1"></form>` : ''
}</body></html>`;

async function run(webSearchOptions: Record<string, unknown>) {
  const parameters: Record<string, unknown> = {
    operation: 'search', query: 'q', webSearchOptions, cacheSettings: { enableCache: true, cacheTTL: 300 },
  };
  const context = {
    getInputData: () => [{ json: {} }],
    getNodeParameter: (name: string, _i: number, fallback?: unknown) => (name in parameters ? parameters[name] : fallback),
    getNode: () => TEST_NODE,
    continueOnFail: () => false,
    addExecutionHints: jest.fn(),
    logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
    helpers: {},
  } as unknown as IExecuteFunctions;
  const [items] = await new DuckDuckGo().execute.call(context);
  return items.map((item) => item.json);
}

const sent = () => (mockedAxios.post as jest.Mock).mock.calls.map((call) => (call[1] as URLSearchParams).get('df'));

beforeEach(() => {
  clearCache();
  resetChallengeCooldown();
  mockedAxios.post = jest.fn()
    .mockResolvedValueOnce({ status: 200, data: page(1, 10) })
    .mockResolvedValue({ status: 200, data: page(11) });
});

const MARCH = { timeFilter: 'custom', dateFrom: '2019-03-01T00:00:00', dateTo: '2019-03-31T00:00:00' };

it('sends the range with the first and with later pages', async () => {
  const items = await run({ ...MARCH, maxResults: 20 });

  expect(items).toHaveLength(20);
  expect(sent()).toEqual(['2019-03-01..2019-03-31', '2019-03-01..2019-03-31']);
});

it('keeps the ranges apart in the cache', async () => {
  await run(MARCH);
  await run(MARCH);
  await run({ ...MARCH, dateTo: '2019-03-30' });

  expect(sent()).toEqual(['2019-03-01..2019-03-31', '2019-03-01..2019-03-30']);
});

it('sends no request for a range it cannot use', async () => {
  expect(await run({ timeFilter: 'custom' })).toEqual([
    expect.objectContaining({ error: expect.stringContaining('From Date is empty') }),
  ]);
  expect(await run({ ...MARCH, dateTo: '2019-02-01' })).toEqual([
    expect.objectContaining({ error: expect.stringContaining('From Date 2019-03-01 is after To Date 2019-02-01') }),
  ]);
  expect(mockedAxios.post).not.toHaveBeenCalled();
});

it('ignores dates that are left over from another choice', async () => {
  await run({ ...MARCH, timeFilter: 'w' });
  await run({ ...MARCH, timeFilter: '' });

  expect(sent()).toEqual(['w', null]);
});
