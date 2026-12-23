/**
 * Unit tests for instantAnswer.ts — DuckDuckGo Instant Answer API client.
 * axios is mocked; no real network calls.
 */

jest.mock('axios');

import axios from 'axios';
import { getInstantAnswer } from '../instantAnswer';

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('instantAnswer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns an error for an empty query without calling axios', async () => {
    mockedAxios.get = jest.fn();
    const r = await getInstantAnswer('   ');
    expect(r.error).toBe('No query provided');
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it('parses abstract, source, heading, type and makes the image absolute', async () => {
    mockedAxios.get = jest.fn().mockResolvedValue({
      data: {
        Heading: 'DuckDuckGo',
        AbstractText: 'DuckDuckGo is an internet search engine.',
        AbstractSource: 'Wikipedia',
        AbstractURL: 'https://en.wikipedia.org/wiki/DuckDuckGo',
        Image: '/i/abc.png',
        Type: 'A',
        RelatedTopics: [],
      },
    });
    const r = await getInstantAnswer('duckduckgo');
    expect(r.error).toBeUndefined();
    expect(r.heading).toBe('DuckDuckGo');
    expect(r.abstract).toContain('search engine');
    expect(r.abstractSource).toBe('Wikipedia');
    expect(r.type).toBe('A');
    expect(r.image).toBe('https://duckduckgo.com/i/abc.png');
  });

  it('returns the readable facts of the infobox, the entity and the official site', async () => {
    mockedAxios.get = jest.fn().mockResolvedValue({
      data: {
        Entity: 'company',
        OfficialWebsite: 'https://example.com/',
        Infobox: {
          content: [
            { data_type: 'string', label: 'Founded', value: ' 2008 ', wiki_order: 0 },
            { data_type: 'string', label: 'Employees', value: 200 },
            { data_type: 'string', label: 'Empty', value: '' },
            { data_type: 'twitter_profile', label: 'Twitter profile', value: 'example' },
            { data_type: 'instance', label: 'Instance of', value: { id: 'Q1' } },
            null,
          ],
          meta: [{ data_type: 'string', label: 'article_title', value: 'Example' }],
        },
      },
    });
    expect(await getInstantAnswer('q')).toMatchObject({
      entity: 'company',
      officialWebsite: 'https://example.com/',
      infobox: [{ label: 'Founded', value: '2008' }, { label: 'Employees', value: '200' }],
    });
  });

  it('leaves the three fields out when DuckDuckGo sends none, or an empty text instead', async () => {
    for (const data of [{}, { Infobox: '', Entity: '', OfficialWebsite: '' }, { Infobox: { content: [] }, Entity: null }]) {
      mockedAxios.get = jest.fn().mockResolvedValue({ data });
      const answer = await getInstantAnswer('q');
      for (const field of ['infobox', 'entity', 'officialWebsite']) expect(answer).not.toHaveProperty(field);
    }
  });

  it('keeps already-absolute image URLs unchanged', async () => {
    mockedAxios.get = jest.fn().mockResolvedValue({ data: { Image: 'https://x.com/y.png', RelatedTopics: [] } });
    const r = await getInstantAnswer('q');
    expect(r.image).toBe('https://x.com/y.png');
  });

  it('captures a direct Answer (e.g. calculations)', async () => {
    mockedAxios.get = jest.fn().mockResolvedValue({ data: { Answer: '42', AnswerType: 'calc', RelatedTopics: [] } });
    const r = await getInstantAnswer('6 * 7');
    expect(r.answer).toBe('42');
    expect(r.answerType).toBe('calc');
  });

  it('flattens both flat and nested (category) related topics', async () => {
    mockedAxios.get = jest.fn().mockResolvedValue({
      data: {
        RelatedTopics: [
          { Text: 'Topic A', FirstURL: 'https://a.com' },
          { Name: 'Category', Topics: [{ Text: 'Sub B', FirstURL: 'https://b.com' }] },
          { something: 'ignored' },
        ],
      },
    });
    const r = await getInstantAnswer('q');
    expect(r.relatedTopics).toEqual([
      { text: 'Topic A', url: 'https://a.com' },
      { text: 'Sub B', url: 'https://b.com' },
    ]);
  });

  it('reports a timeout error', async () => {
    mockedAxios.get = jest.fn().mockRejectedValue({ code: 'ECONNABORTED' });
    const r = await getInstantAnswer('q', { timeout: 1234 });
    expect(r.error).toBe('Timed out after 1234ms');
    expect(r.abstract).toBe('');
  });

  it('reports an HTTP error', async () => {
    mockedAxios.get = jest.fn().mockRejectedValue({ response: { status: 500 } });
    const r = await getInstantAnswer('q');
    expect(r.error).toBe('HTTP 500');
  });
});
