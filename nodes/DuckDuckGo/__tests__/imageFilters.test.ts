/**
 * Image Search filters.
 *
 * DuckDuckGo answers an unknown filter value with 200 and the unfiltered list,
 * so a wrong value cannot be noticed from the response. These tests hold the
 * parts that can be checked here: which value goes into which position of `f`,
 * that only values from the closed tables get there, that the editor offers
 * exactly those values, and that a filter is part of the cache key.
 * Whether DuckDuckGo honours each value was checked live, not here.
 */

jest.mock('../directSearch');
jest.mock('../fallbackSearch');

import { directImageSearch } from '../directSearch';
import { DuckDuckGo } from '../DuckDuckGo.node';
import { clearCache, getCached } from '../cache';
import { resetChallengeCooldown } from '../challengeCooldown';
import {
  IMAGE_FILTER_SLOTS,
  NO_IMAGE_FILTERS,
  buildImageFilterParam,
  hasImageFilters,
  validateImageFilters,
} from '../imageFilters';

const mockedImages = directImageSearch as jest.MockedFunction<typeof directImageSearch>;

const IMAGE_RESULTS = Array.from({ length: 12 }, (_, i) => ({
  title: `Image ${i}`,
  url: `https://e.com/${i}.jpg`,
  thumbnail: `https://e.com/${i}-t.jpg`,
  source: `https://e.com/page${i}`,
  height: 100,
  width: 100,
}));

describe('imageFilters: the f parameter', () => {
  it('is six empty positions when nothing is set, as it was before the filters existed', () => {
    expect(NO_IMAGE_FILTERS).toBe(',,,,,');
    expect(buildImageFilterParam(undefined)).toBe(',,,,,');
    expect(buildImageFilterParam({})).toBe(',,,,,');
  });

  it('puts every value into its own position: time, size, color, type, layout, license', () => {
    const positions = IMAGE_FILTER_SLOTS.map(slot => slot.wire);
    expect(positions).toEqual(['time', 'size', 'color', 'type', 'layout', 'license']);
    IMAGE_FILTER_SLOTS.forEach((slot, index) => {
      for (const value of slot.values) {
        const parts = buildImageFilterParam({ [slot.option]: value }).split(',');
        expect(parts).toHaveLength(6);
        expect(parts[index]).toBe(`${slot.wire}:${value}`);
        expect(parts.filter((_, i) => i !== index).every(part => part === '')).toBe(true);
      }
    });
  });

  it('combines filters without moving any of them', () => {
    expect(
      buildImageFilterParam({
        timeFilter: 'Month',
        sizeFilter: 'Wallpaper',
        colorFilter: 'Blue',
        typeFilter: 'photo',
        layoutFilter: 'Wide',
        licenseFilter: 'Share',
      }),
    ).toBe('time:Month,size:Wallpaper,color:Blue,type:photo,layout:Wide,license:Share');
    expect(buildImageFilterParam({ sizeFilter: 'Wallpaper', layoutFilter: 'Wide' })).toBe(',size:Wallpaper,,,layout:Wide,');
  });

  it('sends nothing for a value outside the tables, even when called without validating first', () => {
    const forged: any = { sizeFilter: 'Huge', colorFilter: 'red', typeFilter: 'photo,size:Large', layoutFilter: '__proto__' };
    expect(buildImageFilterParam(forged)).toBe(',,,,,');
    // the case of the value matters: DuckDuckGo does not tell a wrong one from a right one
    expect(buildImageFilterParam({ colorFilter: 'blue' })).toBe(',,,,,');
  });
});

describe('imageFilters: validation', () => {
  it('keeps the filters that are set and drops empty or missing ones', () => {
    expect(validateImageFilters({})).toEqual({ filters: {} });
    expect(validateImageFilters({ sizeFilter: '', colorFilter: null, typeFilter: undefined })).toEqual({ filters: {} });
    expect(validateImageFilters({ sizeFilter: 'Large', colorFilter: '' })).toEqual({ filters: { sizeFilter: 'Large' } });
    expect(hasImageFilters({})).toBe(false);
    expect(hasImageFilters(undefined)).toBe(false);
    expect(hasImageFilters({ sizeFilter: 'Large' })).toBe(true);
  });

  it('names the option and the allowed values when a value is not in the table', () => {
    const wrong: Array<[string, unknown, string]> = [
      ['sizeFilter', 'Huge', 'Invalid Size "Huge"'],
      ['colorFilter', 'blue', 'Invalid Color "blue"'],
      ['typeFilter', 'Photo', 'Invalid Image Type "Photo"'],
      ['layoutFilter', 'wide', 'Invalid Layout "wide"'],
      ['licenseFilter', 'CC0', 'Invalid License "CC0"'],
      ['timeFilter', 'd', 'Invalid Time Period "d"'],
      ['sizeFilter', '__proto__', 'Invalid Size "__proto__"'],
      ['sizeFilter', 'Large,color:Red', 'Invalid Size "Large,color:Red"'],
    ];
    for (const [option, value, message] of wrong) {
      const result = validateImageFilters({ [option]: value });
      expect(result.error).toContain(message);
      expect(result.error).toContain('or leave it empty for any');
      expect(result.filters).toEqual({});
    }
    expect(validateImageFilters({ timeFilter: 'd' }).error).toContain('Day, Week, Month, Year');
  });

  it('cuts a very long value in the message', () => {
    const result = validateImageFilters({ colorFilter: 'x'.repeat(500) });
    expect(result.error!.length).toBeLessThan(250);
  });
});

describe('Image Search in the editor', () => {
  const imageOptions: any = new DuckDuckGo().description.properties.find((p: any) => p.name === 'imageSearchOptions');

  it('offers exactly the values of the tables, and Any as the default of every filter', () => {
    for (const slot of IMAGE_FILTER_SLOTS) {
      const option = imageOptions.options.find((o: any) => o.name === slot.option);
      expect(option).toBeDefined();
      expect(option.type).toBe('options');
      expect(option.default).toBe('');
      const offered = option.options.map((o: any) => o.value);
      // Any first; the rest in the order the editor shows them, which is not always the order of the table
      expect(offered[0]).toBe('');
      expect([...offered].sort()).toEqual(['', ...slot.values].sort());
    }
  });

  it('does not store a filter until one is added, so an older workflow searches as before', () => {
    expect(Object.keys(imageOptions.default).sort()).toEqual(['maxResults', 'region', 'safeSearch']);
  });
});

describe('Image Search with filters', () => {
  const context = (imageSearchOptions: Record<string, unknown>, query = 'dragon') => ({
    getInputData: () => [{ json: {} }],
    getNode: () => ({ id: 'n', name: 'DuckDuckGo', type: 't', typeVersion: 1, position: [0, 0], parameters: {} }),
    continueOnFail: () => false,
    logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
    addExecutionHints: jest.fn(),
    helpers: {
      returnJsonArray: (items: any[]) => items.map((json: any, item: number) => ({ json, pairedItem: { item } })),
    },
    getNodeParameter: (name: string, _i: number, fallback?: unknown) => {
      if (name === 'operation') return 'searchImages';
      if (name === 'imageQuery') return query;
      if (name === 'imageSearchOptions') return { maxResults: 10, ...imageSearchOptions };
      if (name === 'cacheSettings') return { enableCache: true, cacheTTL: 300 };
      if (name === 'errorHandling') return 'continueOnFail';
      if (name === 'debugMode') return false;
      return fallback;
    },
  });

  const run = (options: Record<string, unknown>, query?: string) => {
    const ctx = context(options, query);
    return (new DuckDuckGo().execute as any).call(ctx).then((out: any) => ({ out, ctx }));
  };
  const sentOptions = (call = 0) => (mockedImages.mock.calls[call][2] ?? {}) as Record<string, unknown>;

  beforeEach(() => {
    jest.clearAllMocks();
    clearCache();
    resetChallengeCooldown();
    mockedImages.mockResolvedValue({ results: IMAGE_RESULTS, vqd: '3-1-1' } as any);
  });

  it('hands the chosen filters to the search, and an empty set when none is chosen', async () => {
    await run({ sizeFilter: 'Wallpaper', layoutFilter: 'Wide', colorFilter: '' });
    expect(sentOptions().filters).toEqual({ sizeFilter: 'Wallpaper', layoutFilter: 'Wide' });

    await run({}, 'another query');
    expect(sentOptions(1).filters).toEqual({});
  });

  it('refuses a value outside the tables before any request, whatever the editor would have offered', async () => {
    const wrong: Array<[Record<string, string>, string]> = [
      [{ sizeFilter: 'Huge' }, 'Invalid Size "Huge"'],
      [{ colorFilter: 'blue' }, 'Invalid Color "blue"'],
      [{ licenseFilter: 'CC0' }, 'Invalid License "CC0"'],
      [{ timeFilter: 'w' }, 'Invalid Time Period "w"'],
    ];
    for (const [bad, message] of wrong) {
      let text: string;
      try {
        const { out } = await run(bad);
        text = String(out[0][0].json.error);
      } catch (error) {
        text = (error as Error).message;
      }
      expect(mockedImages).not.toHaveBeenCalled();
      expect(text).toContain(message);
    }
  });

  it('ignores options of an older workflow that have other names (size, color, type, layout, timePeriod), so it searches as before', async () => {
    await run({ size: 'Large', color: 'Red', type: 'photo', layout: 'Wide', timePeriod: 'd' });
    expect(sentOptions().filters).toEqual({});
  });

  it('does not serve an answer cached for one filter to a search with another, or with none', async () => {
    await run({});
    await run({ sizeFilter: 'Large' });
    await run({ sizeFilter: 'Wallpaper' });
    await run({ sizeFilter: 'Large', colorFilter: 'Red' });
    expect(mockedImages).toHaveBeenCalledTimes(4);

    // the same four again are all served from the cache
    await run({});
    await run({ sizeFilter: 'Large' });
    await run({ sizeFilter: 'Wallpaper' });
    await run({ sizeFilter: 'Large', colorFilter: 'Red' });
    expect(mockedImages).toHaveBeenCalledTimes(4);
  });

  it('keeps the cache key of a search without filters as it was: an empty value is the same search as none', async () => {
    await run({});
    await run({ sizeFilter: '', colorFilter: '' });
    expect(mockedImages).toHaveBeenCalledTimes(1);
    // the literal key of the version before the filters: no `filters` field, not even an empty one
    const literal = '{"operation":"searchImages","query":"dragon","options":{"safeSearch":0,"locale":"wt-wt"},"maxResults":10}';
    expect(getCached(literal)).toBeDefined();
  });

  it('fails only the item whose value is wrong when several items are searched, and keeps the others', async () => {
    const items = [{ json: { n: 1, size: 'Large' } }, { json: { n: 2, size: 'huge', success: true, error: 'old' } }, { json: { n: 3, size: 'Small' } }];
    const base = context({});
    const ctx = {
      ...base,
      // as in n8n: the argument is the index of an input, and there is only input 0
      getInputData: jest.fn((inputIndex = 0) => (inputIndex === 0 ? items : undefined)),
      getNodeParameter: (name: string, i: number, fallback?: unknown) =>
        name === 'imageSearchOptions' ? { maxResults: 10, sizeFilter: items[i].json.size } : (base.getNodeParameter as any)(name, i, fallback),
    };
    const out = await (new DuckDuckGo().execute as any).call(ctx);
    const rows = out[0];
    const failed = rows.filter((row: any) => row.json.success === false);
    expect(failed).toHaveLength(1);
    expect(failed[0].json.error).toContain('Invalid Size "huge"');
    expect(failed[0].json.n).toBe(2);
    // the fields of the failure win over fields of the input with the same name
    expect(failed[0].json.operation).toBe('searchImages');
    expect(failed[0].pairedItem).toEqual({ item: 1 });
    expect(rows.filter((row: any) => row.json.sourceType === 'image')).toHaveLength(20);
    expect(mockedImages).toHaveBeenCalledTimes(2);
  });

  it('says what was asked when the filters leave nothing, and puts a hint on the output', async () => {
    mockedImages.mockResolvedValue({ results: [], vqd: '3-1-1' } as any);
    const { out, ctx } = await run({ licenseFilter: 'Public', timeFilter: 'Day' });
    const item = out[0][0].json;
    expect(item.count).toBe(0);
    expect(item.filtersRequested).toEqual({ timeFilter: 'Day', licenseFilter: 'Public' });
    expect(ctx.addExecutionHints).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'warning', message: expect.stringContaining('No images matched the filters (time: Day, license: Public)') }),
    );
  });

  it('adds nothing to an empty answer of a search without filters', async () => {
    mockedImages.mockResolvedValue({ results: [], vqd: '3-1-1' } as any);
    const { out, ctx } = await run({});
    expect(out[0][0].json.count).toBe(0);
    expect(out[0][0].json).not.toHaveProperty('filtersRequested');
    expect(ctx.addExecutionHints).not.toHaveBeenCalled();
  });

  it('keeps the shape of the result items unchanged when there are results', async () => {
    const { out } = await run({ sizeFilter: 'Large' });
    expect(out[0]).toHaveLength(10);
    expect(Object.keys(out[0][0].json).sort()).toEqual(
      ['description', 'height', 'imageUrl', 'source', 'sourceType', 'thumbnailUrl', 'title', 'url', 'width'],
    );
  });

  it('reports the filters in the raw result too', async () => {
    const { out } = await run({ colorFilter: 'Teal', returnRawResults: true });
    expect(out[0][0].json.filtersRequested).toEqual({ colorFilter: 'Teal' });
  });
});
