/**
 * Search operators through the node itself, with the value types the editor and
 * expressions really give. The unit tests once passed only lists for OR Terms
 * while the editor stores text, and the option failed on every use.
 */

jest.mock('axios');

import axios from 'axios';
import type { IExecuteFunctions } from 'n8n-workflow';
import { DuckDuckGo } from '../DuckDuckGo.node';
import { clearCache } from '../cache';
import { resetChallengeCooldown } from '../challengeCooldown';
import { REGIONS } from '../constants';
import { TEST_NODE } from './testNode';

const mockedAxios = axios as jest.Mocked<typeof axios>;

const PAGE = `<html><body><form id="search_form" action="/html/"></form><div id="links"><div class="result results_links results_links_deep web-result">
  <h2 class="result__title"><a class="result__a" href="https://example.com/1">One</a></h2>
  <a class="result__snippet" href="https://example.com/1">Snippet</a>
</div></div>${'<!-- padding -->'.repeat(80)}</body></html>`;

async function run(webSearchOptions: Record<string, unknown>) {
  const parameters: Record<string, unknown> = { operation: 'search', query: 'q', webSearchOptions };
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

const sentQuery = () => ((mockedAxios.post as jest.Mock).mock.calls[0][1] as URLSearchParams).get('q');

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  resetChallengeCooldown();
  mockedAxios.post = jest.fn().mockResolvedValue({ status: 200, data: PAGE });
});

it.each([
  ['OR Terms as the editor stores them', { or: 'python, javascript' }, 'q python OR javascript'],
  ['one text with operators', 'site:arxiv.org filetype:pdf', 'q site:arxiv.org filetype:pdf'],
  ['a number from an expression', { exclude: 2024 }, 'q -2024'],
  ['a language that was refused before', { language: 'fa' }, 'q language:fa'],
  ['no values', { site: '' }, 'q'],
  ['expressions that gave nothing', { site: false, exclude: NaN, or: ['python', null, undefined], intitle: null }, 'q python'],
  ['a list for one field', { site: ['a.com', 'b.com'] }, 'q site:a.com,b.com'],
  ['inch marks in OR Terms', { or: '5" pipe, 6" nail, valve' }, 'q 5" pipe OR 6" nail OR valve'],
  ['a comma inside a quoted OR term', { or: '"Hello, World", foo' }, 'q "Hello, World" OR foo'],
])('sends the query for %s', async (_name, searchOperators, expected) => {
  const items = await run({ useSearchOperators: true, searchOperators });

  expect(sentQuery()).toBe(expected);
  expect(items[0]).toMatchObject({ title: 'One' });
});

it('uses stored values with the switch off, as before', async () => {
  await run({ searchOperators: { site: 'example.com' } });

  expect(sentQuery()).toBe('q site:example.com');
});

it('offers every region once', () => {
  const values = REGIONS.map((region) => region.value);
  expect(new Set(values).size).toBe(values.length);
  expect(values).toEqual(expect.arrayContaining(['tr-tr', 'ua-uk', 'cn-zh', 'vn-vi', 'vn-en', 'wt-wt']));
});
