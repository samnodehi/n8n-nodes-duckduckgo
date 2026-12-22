/**
 * Video Search filters: Time Period and Duration, sent in the `f` parameter.
 */

jest.mock('axios');
jest.mock('../fallbackSearch');

import axios from 'axios';
import { buildVideoFilterParam, validateVideoFilters } from '../videoFilters';
import { DuckDuckGo } from '../DuckDuckGo.node';
import { fallbackVideoSearch } from '../fallbackSearch';
import { clearCache } from '../cache';
import { resetChallengeCooldown } from '../challengeCooldown';
import { TEST_NODE } from './testNode';

const mockedAxios = axios as jest.Mocked<typeof axios>;
const mockedFallback = fallbackVideoSearch as jest.MockedFunction<typeof fallbackVideoSearch>;

const VQD = '4-142907716215351487660642192699445978524';

const video = { content: 'https://e.com/v1', title: 'Video', description: 'd', duration: '1:00', images: {}, publisher: 'x', statistics: {} };

/** The token page, then the answer of v.js. */
const serve = (answer: { status: number; data: string }) => {
  mockedAxios.get = jest.fn().mockImplementation(async (url: string) =>
    String(url).includes('/v.js') ? answer : { status: 200, data: `vqd="${VQD}"` });
};
const found = (results: unknown[]) => ({ status: 200, data: JSON.stringify({ results }) });

const sentFilter = () => {
  const url = (mockedAxios.get as jest.Mock).mock.calls.map((c) => String(c[0])).find((u) => u.includes('/v.js'));
  return new URL(url as string).searchParams.get('f');
};

let addExecutionHints: jest.Mock;

const run = async (videoSearchOptions: Record<string, unknown>, enableCache = false) => {
  const context = {
    getInputData: () => [{ json: {} }],
    getNode: () => TEST_NODE,
    continueOnFail: () => false,
    logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
    addExecutionHints,
    helpers: {
      returnJsonArray: (items: any[]) => items.map((json: any, item: number) => ({ json, pairedItem: { item } })),
    },
    getNodeParameter: (name: string, _i: number, fallback?: unknown) => {
      if (name === 'operation') return 'searchVideos';
      if (name === 'videoQuery') return 'q';
      if (name === 'videoSearchOptions') return videoSearchOptions;
      if (name === 'cacheSettings') return { enableCache, cacheTTL: 300 };
      if (name === 'errorHandling') return 'continueOnFail';
      if (name === 'debugMode') return false;
      return fallback;
    },
  };
  const out = await (new DuckDuckGo().execute as any).call(context);
  return out[0].map((item: any) => item.json);
};

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  resetChallengeCooldown();
  addExecutionHints = jest.fn();
});

describe('the f parameter', () => {
  it('has four positions: time, definition, duration, license', () => {
    expect(buildVideoFilterParam(undefined)).toBe(',,,');
    expect(buildVideoFilterParam({ timeFilter: 'w' })).toBe('publishedAfter:w,,,');
    expect(buildVideoFilterParam({ durationFilter: 'long' })).toBe(',,videoDuration:long,');
    expect(buildVideoFilterParam({ timeFilter: 'd', durationFilter: 'short' })).toBe('publishedAfter:d,,videoDuration:short,');
    expect(buildVideoFilterParam({ timeFilter: 'y', durationFilter: 'x,y' })).toBe(',,,');
  });

  it('refuses a value that is not offered', () => {
    expect(validateVideoFilters({ timeFilter: 'y' }).error).toContain('Time Period');
    expect(validateVideoFilters({ durationFilter: 'Short' }).error).toContain('Duration');
    expect(validateVideoFilters({ timeFilter: '', durationFilter: null })).toEqual({ filters: {} });
  });
});

describe('Video Search with filters', () => {
  it('sends them, and sends none when none is set', async () => {
    serve(found([video]));
    await run({ timeFilter: 'm', durationFilter: 'medium' });
    expect(sentFilter()).toBe('publishedAfter:m,,videoDuration:medium,');

    serve(found([video]));
    await run({});
    expect(sentFilter()).toBe(',,,');
  });

  it('does not answer a filtered search from the cache of an unfiltered one', async () => {
    serve(found([video]));
    await run({}, true);
    serve(found([video]));
    await run({ durationFilter: 'long' }, true);

    expect(sentFilter()).toBe(',,videoDuration:long,');
  });

  it('says that the filters left nothing', async () => {
    serve(found([]));

    const [json] = await run({ durationFilter: 'long' });

    expect(json).toMatchObject({ success: true, count: 0, filtersRequested: { durationFilter: 'long' } });
    expect(addExecutionHints).toHaveBeenCalledWith(expect.objectContaining({ type: 'warning' }));
  });

  it('reports a failure and does not fall back to unfiltered web links', async () => {
    serve({ status: 500, data: 'error' });

    const [json] = await run({ durationFilter: 'long' });

    expect(json.success).toBe(false);
    expect(mockedFallback).not.toHaveBeenCalled();
  });

  it('stops before any request on a wrong value', async () => {
    serve(found([video]));

    const [json] = await run({ timeFilter: 'year' });

    expect(json.error).toContain('Invalid Time Period');
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });
});
