/**
 * DuckDuckGo n8n node
 */
import {
  IExecuteFunctions,
  INode,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  IDataObject,
  NodeApiError,
  NodeConnectionTypes,
  NodeOperationError,
} from 'n8n-workflow';

import { searchNews, searchVideos } from './newsVideoSearch';

// Import our direct search implementations
import {
  directWebSearch,
  directImageSearch,
  getSafeSearchString,
  pauseBeforeNextPage,
  WEB_PAGE_SIZE,
} from './directSearch';
import { buildDateRange } from './dateRange';
import { validateImageFilters, hasImageFilters, ImageFilters } from './imageFilters';
import { takeStoredVqd, storeVqd } from './vqdStore';
import { applyRankingRules, rulesFromOptions, rankingRulesProperty } from './resultRanking';
import { collectPages, Shortfall } from './resultPagination';
import { stripTrackingParameters } from './urlNormalize';


import {
  DuckDuckGoOperation,
  SafeSearchLevel,
  TimePeriod,
  SearchOptions,
  SearchTimeType,
} from './types';

import {
  processWebSearchResults,
  processImageSearchResults,
  processNewsSearchResults,
  processVideoSearchResults,
} from './processors';

import { DEFAULT_PARAMETERS, NODE_INFO, REGIONS, BROWSER_USER_AGENT } from './constants';

import {
  parseApiError,
  createLogEntry,
  makeDebugLogger,
  DebugLogger,
  LogLevel,
} from './utils';

import {
  getCached,
  setCache,
} from './cache';


import { buildSearchQuery, normaliseSearchOperators, validateSearchOperators, OPERATOR_INFO } from './searchOperators';
import { fallbackNewsSearch, fallbackVideoSearch, FallbackSearchResponse } from './fallbackSearch';
import { validateVideoFilters } from './videoFilters';
import { fetchPageContent, fetchPageContents, PageFormat, toPageFormat } from './pageContent';
import { getInstantAnswer } from './instantAnswer';
import { getAutocomplete } from './autocomplete';
import { getCooldownReason } from './challengeCooldown';


/**
 * Validate a numeric safe search value from the UI
 */
function getSafeSearchType(value: number): SafeSearchLevel {
  switch (value) {
    case 0:
      return SafeSearchLevel.Strict;
    case -1:
      return SafeSearchLevel.Moderate;
    case -2:
      return SafeSearchLevel.Off;
    default:
      return SafeSearchLevel.Moderate; // Only for a value the UI cannot send; the node's default is Strict
  }
}

/**
 * Convert time period string to SearchTimeType enum
 */
function getSearchTimeType(value?: string): SearchTimeType {
  switch (value) {
    case 'pastDay':
    case 'd':
      return SearchTimeType.DAY;
    case 'pastWeek':
    case 'w':
      return SearchTimeType.WEEK;
    case 'pastMonth':
    case 'm':
      return SearchTimeType.MONTH;
    case 'pastYear':
    case 'y':
      return SearchTimeType.YEAR;
    case 'anyTime':
    case 'a':
    default:
      return SearchTimeType.ALL; // Default to all time
  }
}


/**
 * Enhanced query builder for improved search quality
 */
function enhanceSearchQuery(query: string, searchType: string = 'web'): string {
  // Clean and prepare query — do not mutate the user query beyond trimming
  const enhancedQuery = query.trim();

  // Note: pattern-based year injection was removed. The query is returned as-is.
  // Explicit search operators are handled upstream via buildSearchQuery().
  void searchType; // parameter retained for API compatibility

  return enhancedQuery;
}

/** English words that say nothing about a topic, for the relevance check of fallback news. */
const FUNCTION_WORDS = new Set((
  'the and for with from that this these those what when where which who whom how why are was were been has have had ' +
  'not but you your they their our his her its about into over under after before between can could will would should may than then there'
).split(' '));

/** The Output Format option; an unknown value is an error of the item. */
function readPageFormat(node: INode, itemIndex: number, value: unknown): PageFormat {
  try {
    return toPageFormat(value);
  } catch (error) {
    throw new NodeOperationError(node, error as Error, { itemIndex });
  }
}

/**
 * Opt-in enrichment: fetch the top-N result pages and attach their extracted
 * main text as `pageContent` (with `pageContentTruncated` / `pageContentError`
 * when relevant). No-op unless `fetchPageContent` is enabled. Shared by Web and
 * News search. Makes HTTP requests to the third-party result sites.
 */
async function enrichWithPageContent(
  results: INodeExecutionData[],
  pageOpts: {
    fetchPageContent?: boolean;
    pageContentMaxResults?: number;
    pageContentMaxLength?: number;
    pageContentTimeout?: number;
    includePageMetadata?: boolean;
    pageContentFormat?: unknown;
  },
  debugLog: DebugLogger | undefined,
  operation: string,
): Promise<void> {
  if (!pageOpts.fetchPageContent || results.length === 0) {
    return;
  }
  const count = Math.min(pageOpts.pageContentMaxResults ?? 3, results.length);
  const pcOptions = {
    timeout: pageOpts.pageContentTimeout ?? 8000,
    maxLength: pageOpts.pageContentMaxLength ?? 2000,
    format: toPageFormat(pageOpts.pageContentFormat),
  };

  // Initialise the field on every returned result for predictable output.
  for (const r of results) {
    r.json.pageContent = '';
  }

  const targets = results.slice(0, count);
  const pcResults = await fetchPageContents(
    targets.map(r => (typeof r.json.url === 'string' ? r.json.url : '')),
    pcOptions,
  );
  targets.forEach((r, i) => {
    const pc = pcResults[i];
    r.json.pageContent = pc.content;
    if (pc.truncated) {
      r.json.pageContentTruncated = true;
    }
    if (pc.error) {
      r.json.pageContentError = pc.error;
    }
    if (pageOpts.includePageMetadata && pc.meta) {
      if (pc.meta.title) r.json.pageTitle = pc.meta.title;
      if (pc.meta.author) r.json.pageAuthor = pc.meta.author;
      if (pc.meta.published) r.json.pagePublished = pc.meta.published;
      if (pc.meta.excerpt) r.json.pageExcerpt = pc.meta.excerpt;
      if (pc.meta.siteName) r.json.pageSiteName = pc.meta.siteName;
      if (pc.meta.modified) r.json.pageModified = pc.meta.modified;
      if (pc.meta.language) r.json.pageLanguage = pc.meta.language;
    }
  });

  debugLog?.(createLogEntry(
      LogLevel.INFO,
      `Fetched page content for ${count} of ${results.length} ${operation} results`,
      operation,
    { count, pageContentOptions: pcOptions },
  ));
}


/**
 * DuckDuckGo node implementation with cleanly separated operations
 */
export class DuckDuckGo implements INodeType {
  description: INodeTypeDescription = {
    displayName: NODE_INFO.DISPLAY_NAME,
    name: NODE_INFO.NAME,
    icon: 'file:duckduckgo.svg',
    group: ['transform'],
    version: NODE_INFO.VERSION,
    subtitle: '={{$parameter["operation"]}}',
    description: NODE_INFO.DESCRIPTION,
    defaults: {
      name: NODE_INFO.DISPLAY_NAME,
    },
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    // @ts-ignore - Enable this node to be used as an AI Agent tool
    usableAsTool: true,
    credentials: [],
    properties: [
      // Operation Selection - The first parameter per requirements
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        default: DuckDuckGoOperation.Search,
        noDataExpression: true,
        required: true,
        description: 'Type of search to perform with DuckDuckGo',
        options: [
          {
            name: 'Web Search',
            value: DuckDuckGoOperation.Search,
            description: 'Search websites and web content',
            action: 'Search the web',
          },
          {
            name: 'Image Search',
            value: DuckDuckGoOperation.SearchImages,
            description: 'Find images across the web',
            action: 'Search for images',
          },
          {
            name: 'News Search',
            value: DuckDuckGoOperation.SearchNews,
            description: 'Discover news articles and updates',
            action: 'Search for news',
          },
          {
            name: 'Video Search',
            value: DuckDuckGoOperation.SearchVideos,
            description: 'Find videos from various sources',
            action: 'Search for videos',
          },
          {
            name: 'Extract Page Content',
            value: DuckDuckGoOperation.ExtractContent,
            description: 'Fetch any URL and extract its main text and metadata',
            action: 'Extract page content from a URL',
          },
          {
            name: 'Instant Answer',
            value: DuckDuckGoOperation.InstantAnswer,
            description: 'Get a direct answer, abstract, or definition from DuckDuckGo',
            action: 'Get an instant answer',
          },
          {
            name: 'Search Suggestions',
            value: DuckDuckGoOperation.Autocomplete,
            description: 'Get query suggestions (autocomplete) for a partial search term',
            action: 'Get search suggestions',
          }
        ],
      },


      // ----------------------------------------
      // Extract Page Content Operation Parameters
      // ----------------------------------------
      {
        displayName: 'URL',
        name: 'url',
        type: 'string',
        required: true,
        default: '',
        description: 'The URL of the page to fetch and extract text from',
        placeholder: 'https://example.com/article',
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.ExtractContent,
            ],
          },
        },
      },
      {
        displayName: 'Options',
        name: 'extractOptions',
        type: 'collection',
        placeholder: 'Add Option',
        default: {},
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.ExtractContent,
            ],
          },
        },
        options: [
          {
            displayName: 'Max Content Length',
            name: 'pageContentMaxLength',
            type: 'number',
            default: 2000,
            description: 'Maximum number of characters of extracted text to keep, or 0 for no limit',
            typeOptions: {
              minValue: 0,
            },
          },
          {
            displayName: 'Page Fetch Timeout',
            name: 'pageContentTimeout',
            type: 'number',
            default: 8000,
            description: 'Maximum time in milliseconds for the whole page download, including redirects',
            typeOptions: {
              minValue: 1000,
              maxValue: 60000,
            },
          },
          {
            displayName: 'Output Format',
            name: 'pageContentFormat',
            type: 'options',
            default: 'text',
            description: 'How the page text is written',
            options: [
              {
                name: 'Plain Text',
                value: 'text',
                description: 'Only the words, without headings, links or tables',
              },
              {
                name: 'Markdown',
                value: 'markdown',
                description: 'Keeps headings, lists, tables, code and links, which a language model can use; the text gets longer',
              },
            ],
          },
          {
            displayName: 'Include Page Metadata',
            name: 'includePageMetadata',
            type: 'boolean',
            default: false,
            description: 'Whether to also return what the page says about itself: title, author, published, modified, excerpt, siteName and language, each only if the page has it',
          },
          {
            displayName: 'Start Character',
            name: 'pageContentStart',
            type: 'number',
            default: 0,
            description: 'Where in the page text to begin, to read a long page in pieces: use pageContentNextStart of the previous output. Each piece downloads the page again.',
            typeOptions: {
              minValue: 0,
            },
          },
        ],
      },

      // ----------------------------------------
      // Instant Answer Operation Parameters
      // ----------------------------------------
      {
        displayName: 'Query',
        name: 'instantAnswerQuery',
        type: 'string',
        required: true,
        default: '',
        description: 'The term or question to get an instant answer for (e.g. a person, place, or concept)',
        placeholder: 'e.g. DuckDuckGo',
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.InstantAnswer,
            ],
          },
        },
      },

      // ----------------------------------------
      // Search Suggestions Operation Parameters
      // ----------------------------------------
      {
        displayName: 'Partial Query',
        name: 'autocompleteQuery',
        type: 'string',
        required: true,
        default: '',
        description: 'The partial search term to get suggestions for',
        placeholder: 'e.g. how to build',
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.Autocomplete,
            ],
          },
        },
      },
      {
        displayName: 'Options',
        name: 'autocompleteOptions',
        type: 'collection',
        placeholder: 'Add Option',
        default: {},
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.Autocomplete,
            ],
          },
        },
        options: [
          {
            displayName: 'Maximum Suggestions',
            name: 'maxResults',
            type: 'number',
            default: 10,
            typeOptions: {
              minValue: 1,
              maxValue: 50,
            },
            description: 'Maximum number of suggestions to return',
          },
          {
            displayName: 'Region',
            name: 'region',
            type: 'options',
            options: REGIONS,
            default: DEFAULT_PARAMETERS.REGION,
            description: 'Region/language for the suggestions',
          },
          {
            displayName: 'Split Into Items',
            name: 'splitIntoItems',
            type: 'boolean',
            default: false,
            description: 'Whether to return one n8n item per suggestion instead of a single item holding the list',
          },
        ],
      },

      // ----------------------------------------
      // Web Search Operation Parameters
      // ----------------------------------------
      {
        displayName: 'Search Query',
        name: 'query',
        type: 'string',
        required: true,
        default: '',
        description: 'The search terms to look for on the web',
        placeholder: 'Enter your search query',
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.Search,
            ],
          },
        },
        typeOptions: {
          minLength: 1,
        },
      },

      // Web Search Configuration
      {
        displayName: 'Web Search Options',
        name: 'webSearchOptions',
        type: 'collection',
        placeholder: 'Add Option',
        default: {
          maxResults: DEFAULT_PARAMETERS.MAX_RESULTS,
          region: DEFAULT_PARAMETERS.REGION,
          safeSearch: DEFAULT_PARAMETERS.SAFE_SEARCH,
        },
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.Search,
            ],
          },
        },
        options: [
          {
            displayName: 'Maximum Results',
            name: 'maxResults',
            type: 'number',
            default: DEFAULT_PARAMETERS.MAX_RESULTS,
            description: 'Maximum number of search results to return; DuckDuckGo may return fewer. Above 10, further result pages are requested if the first holds too few (at most five), and each one counts towards DuckDuckGo\'s rate limit.',
            typeOptions: {
              minValue: 1,
              maxValue: 100,
            },
          },
          rankingRulesProperty,
          {
            displayName: 'Region',
            name: 'region',
            type: 'options',
            default: DEFAULT_PARAMETERS.REGION,
            description: 'The region to target for web search results',
            options: REGIONS,
          },
          {
            displayName: 'Safe Search',
            name: 'safeSearch',
            type: 'options',
            default: DEFAULT_PARAMETERS.SAFE_SEARCH,
            description: 'Content filtering level for web search',
            options: [
              {
                name: 'Strict',
                value: SafeSearchLevel.Strict,
                description: 'Filter explicit content',
              },
              {
                name: 'Moderate',
                value: SafeSearchLevel.Moderate,
                description: 'Less filtering than Strict',
              },
              {
                name: 'Off',
                value: SafeSearchLevel.Off,
                description: 'No content filtering',
              }
            ],
          },

          {
            displayName: 'Time Period',
            name: 'timeFilter',
            type: 'options',
            default: '',
            description: 'Ask DuckDuckGo to limit the results to pages from this period. Pages without a date can be left out too, so the list may be shorter. All Time (the default) sends no limit, unlike News Search, whose Time Period defaults to Past Week.',
            options: [
              {
                name: 'All Time',
                value: '',
                description: 'No time restriction',
              },
              {
                name: 'Past Day',
                value: TimePeriod.PastDay,
                description: 'Last 24 hours',
              },
              {
                name: 'Past Week',
                value: TimePeriod.PastWeek,
                description: 'Last 7 days',
              },
              {
                name: 'Past Month',
                value: TimePeriod.PastMonth,
                description: 'Last 30 days',
              },
              {
                name: 'Past Year',
                value: TimePeriod.PastYear,
                description: 'Last 365 days',
              },
              {
                name: 'Custom Range',
                value: TimePeriod.CustomRange,
                description: 'Between From Date and To Date',
              },
            ],
          },
          {
            displayName: 'From Date',
            name: 'dateFrom',
            type: 'dateTime',
            default: '',
            description: 'First day of the range. Only the day counts, not the time. An expression can give text such as 2026-01-31.',
            displayOptions: {
              show: {
                timeFilter: [TimePeriod.CustomRange],
              },
            },
          },
          {
            displayName: 'To Date',
            name: 'dateTo',
            type: 'dateTime',
            default: '',
            description: 'Last day of the range, or empty for today (UTC). Only the day counts, not the time.',
            displayOptions: {
              show: {
                timeFilter: [TimePeriod.CustomRange],
              },
            },
          },
          {
            displayName: 'Return Raw Results',
            name: 'returnRawResults',
            type: 'boolean',
            default: false,
            description: 'Whether to return the raw API response instead of processed results',
          },
          {
            displayName: 'Fetch Page Content',
            name: 'fetchPageContent',
            type: 'boolean',
            default: false,
            description: 'Whether to fetch each result page and extract its main text into a pageContent field (makes extra requests to third-party sites, so it is slower and not limited to DuckDuckGo)',
          },
          {
            displayName: 'Number of Results to Fetch',
            name: 'pageContentMaxResults',
            type: 'number',
            default: 3,
            description: 'How many of the top results to fetch and extract page content for',
            typeOptions: {
              minValue: 1,
              maxValue: 20,
            },
            displayOptions: {
              show: {
                fetchPageContent: [true],
              },
            },
          },
          {
            displayName: 'Max Content Length',
            name: 'pageContentMaxLength',
            type: 'number',
            default: 2000,
            description: 'Maximum number of characters of extracted text to keep, or 0 for no limit',
            typeOptions: {
              minValue: 0,
            },
            displayOptions: {
              show: {
                fetchPageContent: [true],
              },
            },
          },
          {
            displayName: 'Page Fetch Timeout',
            name: 'pageContentTimeout',
            type: 'number',
            default: 8000,
            description: 'Maximum time in milliseconds for each page download, including redirects',
            typeOptions: {
              minValue: 1000,
              maxValue: 60000,
            },
            displayOptions: {
              show: {
                fetchPageContent: [true],
              },
            },
          },
          {
            displayName: 'Output Format',
            name: 'pageContentFormat',
            type: 'options',
            default: 'text',
            description: 'How the page text is written',
            options: [
              {
                name: 'Plain Text',
                value: 'text',
                description: 'Only the words, without headings, links or tables',
              },
              {
                name: 'Markdown',
                value: 'markdown',
                description: 'Keeps headings, lists, tables, code and links, which a language model can use; the text gets longer',
              },
            ],
            displayOptions: {
              show: {
                fetchPageContent: [true],
              },
            },
          },
          {
            displayName: 'Include Page Metadata',
            name: 'includePageMetadata',
            type: 'boolean',
            default: false,
            description: 'Whether to also add what the page says about itself: pageTitle, pageAuthor, pagePublished, pageModified, pageExcerpt, pageSiteName and pageLanguage, each only if the page has it',
            displayOptions: {
              show: {
                fetchPageContent: [true],
              },
            },
          },
          {
            displayName: 'Use Search Operators',
            name: 'useSearchOperators',
            type: 'boolean',
            default: false,
            description: 'Whether to enable advanced search operators',
          },
          {
            displayName: 'Search Operators',
            name: 'searchOperators',
            type: 'collection',
            placeholder: 'Add Search Operator',
            default: {},
            displayOptions: {
              show: {
                useSearchOperators: [true],
              },
            },
            description: 'Advanced search operators to refine your search',
            options: [
              {
                displayName: 'Site',
                name: 'site',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.site.placeholder,
                description: `${OPERATOR_INFO.site.description}. Example: ${OPERATOR_INFO.site.example}.`,
              },
              {
                displayName: 'File Type',
                name: 'filetype',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.filetype.placeholder,
                description: `${OPERATOR_INFO.filetype.description}. Example: ${OPERATOR_INFO.filetype.example}.`,
              },
              {
                displayName: 'In Title',
                name: 'intitle',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.intitle.placeholder,
                description: `${OPERATOR_INFO.intitle.description}. Example: ${OPERATOR_INFO.intitle.example}.`,
              },
              {
                displayName: 'In URL',
                name: 'inurl',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.inurl.placeholder,
                description: `${OPERATOR_INFO.inurl.description}. Example: ${OPERATOR_INFO.inurl.example}.`,
              },
              {
                displayName: 'In Body',
                name: 'inbody',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.inbody.placeholder,
                description: `${OPERATOR_INFO.inbody.description}. Example: ${OPERATOR_INFO.inbody.example}.`,
              },
              {
                displayName: 'Exclude Words',
                name: 'exclude',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.exclude.placeholder,
                description: `${OPERATOR_INFO.exclude.description}. Example: ${OPERATOR_INFO.exclude.example}.`,
              },
              {
                displayName: 'Exact Phrase',
                name: 'exact',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.exact.placeholder,
                description: `${OPERATOR_INFO.exact.description}. Example: ${OPERATOR_INFO.exact.example}.`,
              },
              {
                displayName: 'OR Terms',
                name: 'or',
                type: 'string',
                default: '',
                placeholder: 'term1, term2, term3',
                description: 'Search for any of these terms (comma-separated). Not documented by DuckDuckGo, so it may stop working. Example: python, javascript, typescript.',
              },
              {
                displayName: 'Related',
                name: 'related',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.related.placeholder,
                description: `${OPERATOR_INFO.related.description}. Example: ${OPERATOR_INFO.related.example}.`,
              },
              {
                displayName: 'Cache',
                name: 'cache',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.cache.placeholder,
                description: `${OPERATOR_INFO.cache.description}. Example: ${OPERATOR_INFO.cache.example}.`,
              },
              {
                displayName: 'Define',
                name: 'define',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.define.placeholder,
                description: `${OPERATOR_INFO.define.description}. Example: ${OPERATOR_INFO.define.example}.`,
              },
              {
                displayName: 'All In Title',
                name: 'allintitle',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.allintitle.placeholder,
                description: `${OPERATOR_INFO.allintitle.description}. Example: ${OPERATOR_INFO.allintitle.example}.`,
              },
              {
                displayName: 'All In URL',
                name: 'allinurl',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.allinurl.placeholder,
                description: `${OPERATOR_INFO.allinurl.description}. Example: ${OPERATOR_INFO.allinurl.example}.`,
              },
              {
                displayName: 'All In Text',
                name: 'allintext',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.allintext.placeholder,
                description: `${OPERATOR_INFO.allintext.description}. Example: ${OPERATOR_INFO.allintext.example}.`,
              },
              {
                displayName: 'Location',
                name: 'location',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.location.placeholder,
                description: `${OPERATOR_INFO.location.description}. Example: ${OPERATOR_INFO.location.example}.`,
              },
              {
                displayName: 'Language Code',
                name: 'language',
                type: 'string',
                default: '',
                placeholder: OPERATOR_INFO.language.placeholder,
                description: `${OPERATOR_INFO.language.description}. Example: ${OPERATOR_INFO.language.example}.`,
              },
            ],
          },
        ],
      },

      // ----------------------------------------
      // Image Search Operation Parameters
      // ----------------------------------------
      {
        displayName: 'Image Search Query',
        name: 'imageQuery',
        type: 'string',
        required: true,
        default: '',
        description: 'The search terms to find images for',
        placeholder: 'Enter image search query',
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.SearchImages,
            ],
          },
        },
        typeOptions: {
          minLength: 1,
        },
      },

      // Image Search Configuration
      {
        displayName: 'Image Search Options',
        name: 'imageSearchOptions',
        type: 'collection',
        placeholder: 'Add Option',
        default: {
          maxResults: DEFAULT_PARAMETERS.MAX_RESULTS,
          region: DEFAULT_PARAMETERS.REGION,
          safeSearch: DEFAULT_PARAMETERS.SAFE_SEARCH,
        },
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.SearchImages,
            ],
          },
        },
        options: [
          {
            displayName: 'Maximum Results',
            name: 'maxResults',
            type: 'number',
            default: DEFAULT_PARAMETERS.MAX_RESULTS,
            description: 'Maximum number of image results to return; DuckDuckGo may return fewer',
            typeOptions: {
              minValue: 1,
              maxValue: 100,
            },
          },
          {
            displayName: 'Region',
            name: 'region',
            type: 'options',
            default: DEFAULT_PARAMETERS.REGION,
            description: 'The region to target for image search',
            options: REGIONS,
          },
          {
            displayName: 'Safe Search',
            name: 'safeSearch',
            type: 'options',
            default: DEFAULT_PARAMETERS.SAFE_SEARCH,
            description: 'Content filtering level for images',
            options: [
              {
                name: 'Strict',
                value: SafeSearchLevel.Strict,
                description: 'Filter explicit images',
              },
              {
                name: 'Moderate',
                value: SafeSearchLevel.Moderate,
                description: 'Less filtering than Strict',
              },
              {
                name: 'Off',
                value: SafeSearchLevel.Off,
                description: 'No image filtering',
              }
            ],
          },
          // The filters below are asked of DuckDuckGo, not applied by the node: the
          // list it returns is shorter, and can be empty, when nothing fits. Each
          // value was checked against the live endpoint (see imageFilters.ts).
          {
            displayName: 'Time Period',
            name: 'timeFilter',
            type: 'options',
            default: '',
            description: 'Only images DuckDuckGo found in this period. Fewer results can come back, or none.',
            // eslint-disable-next-line n8n-nodes-base/node-param-options-type-unsorted-items -- ordered by size, period or permission, with Any first
            options: [
              { name: 'Any Time', value: '', description: 'No restriction' },
              { name: 'Past Day', value: 'Day' },
              { name: 'Past Week', value: 'Week' },
              { name: 'Past Month', value: 'Month' },
              { name: 'Past Year', value: 'Year' },
            ],
          },
          {
            displayName: 'Size',
            name: 'sizeFilter',
            type: 'options',
            default: '',
            description: 'Limit the images to a size class chosen by DuckDuckGo',
            // eslint-disable-next-line n8n-nodes-base/node-param-options-type-unsorted-items -- ordered by size, period or permission, with Any first
            options: [
              { name: 'Any Size', value: '', description: 'No restriction' },
              { name: 'Small', value: 'Small' },
              { name: 'Medium', value: 'Medium' },
              { name: 'Large', value: 'Large' },
              { name: 'Wallpaper', value: 'Wallpaper', description: 'Very large images, such as screen backgrounds' },
            ],
          },
          {
            displayName: 'Color',
            name: 'colorFilter',
            type: 'options',
            default: '',
            description: 'Limit the images to a dominant color chosen by DuckDuckGo',
            options: [
              { name: 'Any Color', value: '', description: 'No restriction' },
              { name: 'Black', value: 'Black' },
              { name: 'Black and White', value: 'Monochrome' },
              { name: 'Blue', value: 'Blue' },
              { name: 'Brown', value: 'Brown' },
              { name: 'Gray', value: 'Gray' },
              { name: 'Green', value: 'Green' },
              { name: 'Orange', value: 'Orange' },
              { name: 'Pink', value: 'Pink' },
              { name: 'Purple', value: 'Purple' },
              { name: 'Red', value: 'Red' },
              { name: 'Teal', value: 'Teal' },
              { name: 'White', value: 'White' },
              { name: 'Yellow', value: 'Yellow' },
            ],
          },
          {
            displayName: 'Image Type',
            name: 'typeFilter',
            type: 'options',
            default: '',
            description: 'Limit the images to one kind',
            // eslint-disable-next-line n8n-nodes-base/node-param-options-type-unsorted-items -- ordered by size, period or permission, with Any first
            options: [
              { name: 'Any Type', value: '', description: 'No restriction' },
              { name: 'Photo', value: 'photo' },
              { name: 'Clipart', value: 'clipart' },
              { name: 'Animated GIF', value: 'gif' },
              { name: 'Transparent', value: 'transparent', description: 'Images with a transparent background' },
              { name: 'Line Drawing', value: 'line' },
            ],
          },
          {
            displayName: 'Layout',
            name: 'layoutFilter',
            type: 'options',
            default: '',
            description: 'Limit the images to a shape',
            options: [
              { name: 'Any Layout', value: '', description: 'No restriction' },
              { name: 'Square', value: 'Square' },
              { name: 'Tall', value: 'Tall' },
              { name: 'Wide', value: 'Wide' },
            ],
          },
          {
            displayName: 'License',
            name: 'licenseFilter',
            type: 'options',
            default: '',
            description: 'Limit the images to a usage license as DuckDuckGo labels it. Check the license at the source before you reuse an image: the label is DuckDuckGo\'s, not a legal statement.',
            // eslint-disable-next-line n8n-nodes-base/node-param-options-type-unsorted-items -- ordered by size, period or permission, with Any first
            options: [
              { name: 'Any License', value: '', description: 'No restriction' },
              { name: 'Public Domain', value: 'Public' },
              { name: 'Free to Share and Use', value: 'Share' },
              { name: 'Free to Share and Use Commercially', value: 'ShareCommercially' },
              { name: 'Free to Modify, Share and Use', value: 'Modify' },
              { name: 'Free to Modify, Share and Use Commercially', value: 'ModifyCommercially' },
            ],
          },
          {
            displayName: 'Return Raw Results',
            name: 'returnRawResults',
            type: 'boolean',
            default: false,
            description: 'Whether to return the raw API response instead of processed results',
          },
        ],
      },

      // ----------------------------------------
      // News Search Operation Parameters
      // ----------------------------------------
      {
        displayName: 'News Search Query',
        name: 'newsQuery',
        type: 'string',
        required: true,
        default: '',
        description: 'The search terms to find news articles for',
        placeholder: 'Enter news search query',
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.SearchNews,
            ],
          },
        },
        typeOptions: {
          minLength: 1,
        },
      },

      // News Search Configuration
      {
        displayName: 'News Search Options',
        name: 'newsSearchOptions',
        type: 'collection',
        placeholder: 'Add Option',
        default: {
          maxResults: DEFAULT_PARAMETERS.MAX_RESULTS,
          region: DEFAULT_PARAMETERS.REGION,
          safeSearch: DEFAULT_PARAMETERS.SAFE_SEARCH,
        },
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.SearchNews,
            ],
          },
        },
        options: [
          {
            displayName: 'Maximum Results',
            name: 'maxResults',
            type: 'number',
            default: DEFAULT_PARAMETERS.MAX_RESULTS,
            description: 'Maximum number of news articles to return; DuckDuckGo may return fewer',
            typeOptions: {
              minValue: 1,
              maxValue: 100,
            },
          },
          rankingRulesProperty,
          {
            displayName: 'Region',
            name: 'region',
            type: 'options',
            default: DEFAULT_PARAMETERS.REGION,
            description: 'The region to target for news',
            options: REGIONS,
          },
          {
            displayName: 'Safe Search',
            name: 'safeSearch',
            type: 'options',
            default: DEFAULT_PARAMETERS.SAFE_SEARCH,
            description: 'Content filtering level for news articles',
            options: [
              {
                name: 'Strict',
                value: SafeSearchLevel.Strict,
                description: 'Filter explicit content',
              },
              {
                name: 'Moderate',
                value: SafeSearchLevel.Moderate,
                description: 'Less filtering than Strict',
              },
              {
                name: 'Off',
                value: SafeSearchLevel.Off,
                description: 'No content filtering',
              }
            ],
          },
          {
            displayName: 'Time Period',
            name: 'timePeriod',
            type: 'options',
            default: TimePeriod.PastWeek,
            description: 'Time range for news articles',
            options: [
              {
                name: 'All Time',
                value: TimePeriod.AllTime,
                description: 'No time restriction',
              },
              {
                name: 'Past Day',
                value: TimePeriod.PastDay,
                description: 'Last 24 hours',
              },
              {
                name: 'Past Week',
                value: TimePeriod.PastWeek,
                description: 'Last 7 days',
              },
              {
                name: 'Past Month',
                value: TimePeriod.PastMonth,
                description: 'Last 30 days',
              },
              {
                name: 'Past Year',
                value: TimePeriod.PastYear,
                description: 'Last 365 days',
              },
            ],
          },
          {
            displayName: 'Return Raw Results',
            name: 'returnRawResults',
            type: 'boolean',
            default: false,
            description: 'Whether to return the raw API response instead of processed results',
          },
          {
            displayName: 'Fetch Page Content',
            name: 'fetchPageContent',
            type: 'boolean',
            default: false,
            description: 'Whether to fetch each article page and extract its main text into a pageContent field (makes extra requests to third-party sites, so it is slower and not limited to DuckDuckGo)',
          },
          {
            displayName: 'Number of Results to Fetch',
            name: 'pageContentMaxResults',
            type: 'number',
            default: 3,
            description: 'How many of the top results to fetch and extract page content for',
            typeOptions: {
              minValue: 1,
              maxValue: 20,
            },
            displayOptions: {
              show: {
                fetchPageContent: [true],
              },
            },
          },
          {
            displayName: 'Max Content Length',
            name: 'pageContentMaxLength',
            type: 'number',
            default: 2000,
            description: 'Maximum number of characters of extracted text to keep, or 0 for no limit',
            typeOptions: {
              minValue: 0,
            },
            displayOptions: {
              show: {
                fetchPageContent: [true],
              },
            },
          },
          {
            displayName: 'Page Fetch Timeout',
            name: 'pageContentTimeout',
            type: 'number',
            default: 8000,
            description: 'Maximum time in milliseconds for each page download, including redirects',
            typeOptions: {
              minValue: 1000,
              maxValue: 60000,
            },
            displayOptions: {
              show: {
                fetchPageContent: [true],
              },
            },
          },
          {
            displayName: 'Output Format',
            name: 'pageContentFormat',
            type: 'options',
            default: 'text',
            description: 'How the page text is written',
            options: [
              {
                name: 'Plain Text',
                value: 'text',
                description: 'Only the words, without headings, links or tables',
              },
              {
                name: 'Markdown',
                value: 'markdown',
                description: 'Keeps headings, lists, tables, code and links, which a language model can use; the text gets longer',
              },
            ],
            displayOptions: {
              show: {
                fetchPageContent: [true],
              },
            },
          },
          {
            displayName: 'Include Page Metadata',
            name: 'includePageMetadata',
            type: 'boolean',
            default: false,
            description: 'Whether to also add what the page says about itself: pageTitle, pageAuthor, pagePublished, pageModified, pageExcerpt, pageSiteName and pageLanguage, each only if the page has it',
            displayOptions: {
              show: {
                fetchPageContent: [true],
              },
            },
          },
        ],
      },

      // ----------------------------------------
      // Video Search Operation Parameters
      // ----------------------------------------
      {
        displayName: 'Video Search Query',
        name: 'videoQuery',
        type: 'string',
        required: true,
        default: '',
        description: 'The search terms to find videos for',
        placeholder: 'Enter video search query',
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.SearchVideos,
            ],
          },
        },
        typeOptions: {
          minLength: 1,
        },
      },

      // Video Search Configuration
      {
        displayName: 'Video Search Options',
        name: 'videoSearchOptions',
        type: 'collection',
        placeholder: 'Add Option',
        default: {
          maxResults: DEFAULT_PARAMETERS.MAX_RESULTS,
          region: DEFAULT_PARAMETERS.REGION,
          safeSearch: DEFAULT_PARAMETERS.SAFE_SEARCH,
        },
        displayOptions: {
          show: {
            operation: [
              DuckDuckGoOperation.SearchVideos,
            ],
          },
        },
        options: [
          {
            displayName: 'Duration',
            name: 'durationFilter',
            type: 'options',
            default: '',
            description: 'Only videos of this length',
            options: [
              { name: 'Any', value: '' },
              { name: 'Short (Mostly Under 4 Minutes)', value: 'short' },
              { name: 'Medium (4 to 20 Minutes)', value: 'medium' },
              { name: 'Long (Over 20 Minutes)', value: 'long' },
            ],
          },
          {
            displayName: 'Maximum Results',
            name: 'maxResults',
            type: 'number',
            default: DEFAULT_PARAMETERS.MAX_RESULTS,
            description: 'Maximum number of videos to return; DuckDuckGo may return fewer',
            typeOptions: {
              minValue: 1,
              maxValue: 100,
            },
          },
          rankingRulesProperty,
          {
            displayName: 'Region',
            name: 'region',
            type: 'options',
            default: DEFAULT_PARAMETERS.REGION,
            description: 'The region to target for videos',
            options: REGIONS,
          },
          {
            displayName: 'Safe Search',
            name: 'safeSearch',
            type: 'options',
            default: DEFAULT_PARAMETERS.SAFE_SEARCH,
            description: 'Content filtering level for videos',
            options: [
              {
                name: 'Strict',
                value: SafeSearchLevel.Strict,
                description: 'Filter explicit videos',
              },
              {
                name: 'Moderate',
                value: SafeSearchLevel.Moderate,
                description: 'Less filtering than Strict',
              },
              {
                name: 'Off',
                value: SafeSearchLevel.Off,
                description: 'No video filtering',
              }
            ],
          },
          {
            displayName: 'Return Raw Results',
            name: 'returnRawResults',
            type: 'boolean',
            default: false,
            description: 'Whether to return the raw API response instead of processed results',
          },
          {
            displayName: 'Time Period',
            name: 'timeFilter',
            type: 'options',
            default: '',
            description: 'Only videos published in this period',
            options: [
              { name: 'All Time', value: '' },
              { name: 'Past Day', value: 'd' },
              { name: 'Past Week', value: 'w' },
              { name: 'Past Month', value: 'm' },
            ],
          },
        ],
      },

      // Common Options for all operations
      {
        displayName: 'Error Handling',
        name: 'errorHandling',
        type: 'options',
        default: 'continueOnFail',
        description: 'How errors should be handled',
        options: [
          {
            name: 'Break on Error',
            value: 'breakOnError',
            description: 'Stop executing when an error occurs',
          },
          {
            name: 'Continue on Error',
            value: 'continueOnFail',
            description: 'Continue execution even when errors occur',
          },
        ],
      },
      {
        displayName: 'Debug Mode',
        name: 'debugMode',
        type: 'boolean',
        default: false,
        description: 'Whether to include detailed request and response information for troubleshooting',
      },

      // Cache settings
      {
        displayName: 'Cache Settings',
        name: 'cacheSettings',
        type: 'collection',
        placeholder: 'Add Cache Setting',
        default: {
          cacheTTL: 300,
          enableCache: true,
        },
        options: [
          {
            displayName: 'Enable Cache',
            name: 'enableCache',
            type: 'boolean',
            default: true,
            description: 'Whether to cache search results to improve performance for repeated queries',
          },
          {
            displayName: 'Cache TTL',
            name: 'cacheTTL',
            type: 'number',
            default: 300,
            description: 'Time in seconds to keep results in cache (Time-To-Live)',
            typeOptions: {
              minValue: 60,
              maxValue: 86400, // 24 hours
            },
          },
        ],
      },


    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];
    const debugMode = this.getNodeParameter('debugMode', 0, false) as boolean;
    const debugLog = makeDebugLogger(this.logger, debugMode);


    // Get cache settings
    const cacheSettings = this.getNodeParameter('cacheSettings', 0, {
      enableCache: true,
      cacheTTL: 300,
    }) as {
      enableCache?: boolean;
      cacheTTL?: number;
    };


    const enableCache = cacheSettings?.enableCache !== false;
    const cacheTTL = cacheSettings?.cacheTTL || 300; // Default to 5 minutes if not specified

    // Get the global locale setting

    // Loop through input items
    for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
      try {
        // Get the operation type
        const operation = this.getNodeParameter('operation', itemIndex) as DuckDuckGoOperation;
        let results: INodeExecutionData[] = [];

        // Handle operations
        if (operation === DuckDuckGoOperation.Search) {
          // Get web search specific parameters
          const query = this.getNodeParameter('query', itemIndex) as string;

          // Validate query is not empty
          if (!query || query.trim() === '') {
            throw new NodeOperationError(
              this.getNode(),
              'Query is required for search operation',
              { itemIndex }
            );
          }

          const options = this.getNodeParameter('webSearchOptions', itemIndex, {}) as {
            rankingRules?: unknown;
            maxResults?: number;
            region?: string;
            safeSearch?: number;
            timeFilter?: string;
            dateFrom?: unknown;
            dateTo?: unknown;
            returnRawResults?: boolean;
            useSearchOperators?: boolean;
            searchOperators?: unknown;
            fetchPageContent?: boolean;
            pageContentMaxResults?: number;
            pageContentMaxLength?: number;
            pageContentTimeout?: number;
            includePageMetadata?: boolean;
            pageContentFormat?: unknown;
          };

          // Before the search, so that a wrong value does not cost a request
          if (options.fetchPageContent) readPageFormat(this.getNode(), itemIndex, options.pageContentFormat);

          // Enhanced query processing for better results
          let enhancedQuery = query;
          const operators = normaliseSearchOperators(options.searchOperators);
          // Values are used even with the switch off, as in every version so far
          const hasOperatorValues = Object.keys(operators).length > 0;

          if (hasOperatorValues) {
            const validationErrors = typeof operators === 'string' ? [] : validateSearchOperators(operators);
            if (validationErrors.length === 0) {
              enhancedQuery = buildSearchQuery(query, operators);
            } else if (options.useSearchOperators) {
              throw new NodeOperationError(
                this.getNode(),
                `Invalid search operators: ${validationErrors.join(', ')}`,
                { itemIndex }
              );
            } else {
              enhancedQuery = enhanceSearchQuery(query, 'web');
            }
          } else {
            enhancedQuery = enhanceSearchQuery(query, 'web');
          }

          // Log enhanced query if debug is enabled
          if (debugMode) {
            const logEntry = createLogEntry(
              LogLevel.INFO,
              `Enhanced search query with operators: ${enhancedQuery}`,
              operation,
              { originalQuery: query, enhancedQuery, operators: options.searchOperators }
            );
            debugLog?.(logEntry);
          }

          // The option is a list, but an expression or a tool input can give any text: an unknown period is an error, not an unfiltered search
          // that looks filtered.
          let timeFilter = options.timeFilter == null ? '' : String(options.timeFilter);
          if (timeFilter === TimePeriod.CustomRange) {
            try {
              timeFilter = buildDateRange(options.dateFrom, options.dateTo);
            } catch (error) {
              throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
            }
          } else if (timeFilter !== '' && !['d', 'w', 'm', 'y'].includes(timeFilter)) {
            throw new NodeOperationError(
              this.getNode(),
              `Invalid Time Period "${timeFilter.slice(0, 40)}": use d (past day), w (past week), m (past month), y (past year), custom (with From Date and To Date) or leave it empty for all time`,
              { itemIndex },
            );
          }
          const searchOptions: SearchOptions = {
            safeSearch: getSafeSearchType(options.safeSearch ?? DEFAULT_PARAMETERS.SAFE_SEARCH),
            locale: options.region ?? DEFAULT_PARAMETERS.REGION,
            // Only a real period: All Time (empty) leaves the cache key and the request as they were before this option existed
            ...(timeFilter ? { time: timeFilter } : {}),
          };


          // `maxResults` belongs in the key even though it is not a search option.
          // The results are cut to it before they are cached, so without it a
          // cached ten-result answer would be served to a later request for fifty.
          // Ranking rules belong there too: they decide whether the list is cut
          // and how many pages are fetched.
          const rankingRules = rulesFromOptions(options.rankingRules);
          const cacheKey = JSON.stringify({
            operation,
            query: enhancedQuery,
            options: searchOptions,
            maxResults: options.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS,
            ...(rankingRules.length > 0 ? { rankingRules } : {}),
          });


          // Try to get cached result if cache is enabled
          let result;
          let shortfall: Shortfall | undefined;
          // How many of the collected results the ranking rules leave
          const countKept = (items: Array<{ url: string }>): number =>
            applyRankingRules(
              // Matched as the output will show them, without tracking parameters
              items.map((item) => ({ json: { url: stripTrackingParameters(item.url) } })),
              rankingRules,
            ).length;
          if (enableCache) {
            const cachedResult = getCached<any>(cacheKey);

            if (cachedResult) {
              // Log cache hit if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `Cache hit for web search: ${enhancedQuery}`,
                  operation,
                  { query: enhancedQuery, options: searchOptions, cacheKey }
                );
                debugLog?.(logEntry);
              }

              result = cachedResult;
              shortfall = getCached<Shortfall>(`${cacheKey}|shortfall`);
            }
          }

          try {
            // If result is not in cache, execute the search
            if (!result) {
              // Log request attempt if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `Executing web search for: ${enhancedQuery}`,
                  operation,
                  { query: enhancedQuery, options: searchOptions, cacheEnabled: enableCache }
                );
                debugLog?.(logEntry);
              }

              // SIMPLIFIED: Execute search directly using our direct implementation
              const webOptions = {
                locale: searchOptions.locale || DEFAULT_PARAMETERS.REGION,
                safeSearch: getSafeSearchString(options.safeSearch ?? DEFAULT_PARAMETERS.SAFE_SEARCH),
                ...(searchOptions.time ? { time: searchOptions.time } : {}),
                maxResults: undefined, // Let it fetch all available results
              };
              const directResults = await directWebSearch(this.getNode(), enhancedQuery, webOptions);
              let webResults = directResults.results;
              const maxResults = options.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS;

              // One page holds about ten, so only a larger request is worth
              // more requests: the default stays a single one.
              if (maxResults > WEB_PAGE_SIZE && webResults.length > 0) {
                let nextPage = directResults.nextPage;
                const collected = await collectPages(
                  { results: webResults, nextOffset: nextPage?.offset, vqd: nextPage?.vqd },
                  maxResults,
                  async () => {
                    await pauseBeforeNextPage();
                    const page = await directWebSearch(this.getNode(), enhancedQuery, { ...webOptions, nextPage });
                    nextPage = page.nextPage;
                    return { results: page.results, nextOffset: nextPage?.offset };
                  },
                  debugMode
                    ? (page, offset) => debugLog?.(createLogEntry(
                      LogLevel.INFO,
                      `Fetching additional web results (page ${page}, offset ${offset}) for: ${enhancedQuery}`,
                      operation,
                      { query: enhancedQuery, options: searchOptions, page, offset },
                    ))
                    : undefined,
                  countKept,
                );
                webResults = collected.results;
                shortfall = collected.shortfall;
              }

              // The result shape every search path shares
              result = {
                results: webResults.map(r => ({
                  title: r.title,
                  url: r.url,
                  description: r.description,
                  hostname: new URL(r.url).hostname,
                })),
                noResults: webResults.length === 0,
              };

              //
              // Ranking rules make this cut premature: a result discarded by a
              // rule has to be replaced by one further down the list, and one
              // that was cut here is not there to be promoted. When rules are
              // configured the list is left whole and the cut happens after
              // ranking instead, which is the only order in which "give me ten"
              // and "never from this site" can both hold.
              if (rankingRules.length === 0 && result.results && result.results.length > maxResults) {
                result.results = result.results.slice(0, maxResults);
              }

              // Cache the result if cache is enabled. As for News, an answer cut
              // short by a failure is never cached.
              if (enableCache && result && !shortfall?.transient) {
                setCache(cacheKey, result, cacheTTL);
                if (shortfall) {
                  setCache(`${cacheKey}|shortfall`, shortfall, cacheTTL);
                }

                // Log cache store if debug is enabled
                if (debugMode) {
                  const logEntry = createLogEntry(
                    LogLevel.INFO,
                    `Cached web search result for: ${enhancedQuery}`,
                    operation,
                    { query: enhancedQuery, options: searchOptions, cacheTTL, cacheKey }
                  );
                  debugLog?.(logEntry);
                }
              }
            }

            // Never a short answer without a reason, as for News and Video
            if (shortfall && result) {
              const asked = options.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS;
              // Raw output is the collected list as it is, before ranking and the cut
              const returned = options.returnRawResults || debugMode
                ? result.results.length
                : Math.min(countKept(result.results), asked);
              const message = `Asked DuckDuckGo for ${asked} web results and returned ${returned}: ${shortfall.reason}`;
              this.logger.warn(message, { query: enhancedQuery });
              if (typeof this.addExecutionHints === 'function') {
                this.addExecutionHints({ message, type: 'warning', location: 'outputPane' });
              }
            }

            if (!result || !result.results || !result.results.length) {
              // Log empty results if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `No results found for web search query: ${enhancedQuery}`,
                  operation,
                  { query: enhancedQuery, options: searchOptions }
                );
                debugLog?.(logEntry);
              }

              results = [{
                json: {
                  success: true,
                  query: enhancedQuery,
                  count: 0,
                  results: [],
                  ...(debugMode ? { requestOptions: searchOptions, fromCache: result !== undefined } : {}),
                },
                pairedItem: {
                  item: itemIndex,
                },
              }];

            } else {
              // Return raw results if requested
              if (options.returnRawResults || debugMode) {
                results = [{
                  json: {
                    success: true,
                    query: enhancedQuery,
                    result,
                    ...(debugMode ? { requestOptions: searchOptions, fromCache: result !== undefined } : {}),
                  },
                  pairedItem: {
                    item: itemIndex,
                  },
                }];
              } else {
                // Process and return the results with enhanced data
                const maxResults = options.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS;
                // Ranking runs before the cut to maxResults: discarding afterwards
                // would hand back fewer results than were asked for.
                results = applyRankingRules(
                  processWebSearchResults(result.results as any, itemIndex, result),
                  rulesFromOptions(options.rankingRules),
                ).slice(0, maxResults);

                // Optional, opt-in: enrich the top-N results with extracted page text.
                // Makes extra HTTP requests to the result sites (not DuckDuckGo),
                // so it only runs when the user enables "Fetch Page Content".
                await enrichWithPageContent(results, options, debugLog, operation);

                // Add cache information to the first result if in debug mode
                if (debugMode && results.length > 0) {
                  results[0].json.fromCache = result !== undefined;
                }
              }

            }
          } catch (error) {
            // Create a user-friendly error message
            const errorMessage = parseApiError(error instanceof Error ? error : new Error(String(error)), 'web search');

            // Log detailed error if debug is enabled
            if (debugMode) {
              const logEntry = createLogEntry(
                LogLevel.ERROR,
                `Web search error: ${errorMessage}`,
                operation,
                { query: enhancedQuery, options: searchOptions },
                error instanceof Error ? error : new Error(String(error))
              );
              debugLog?.(logEntry);
            }

            results = [{
              json: {
                success: false,
                error: errorMessage,
                query: enhancedQuery,
                ...(debugMode ? {
                  errorDetails: error instanceof Error ? error.stack : String(error),
                  requestOptions: searchOptions,
                } : {}),
              },
              pairedItem: {
                item: itemIndex,
              },
            }];

          }
        }
        else if (operation === DuckDuckGoOperation.SearchImages) {
          // Get image search specific parameters
          const imageQuery = this.getNodeParameter('imageQuery', itemIndex) as string;
          const imageSearchOptions = this.getNodeParameter('imageSearchOptions', itemIndex, {}) as {
            maxResults?: number;
            safeSearch?: number;
            region?: string;
            returnRawResults?: boolean;
          } & ImageFilters;

          // The options are lists, but an expression or a tool input can give any
          // text, and DuckDuckGo does not reject an unknown filter value: it
          // answers with the unfiltered list. So a value outside the tables is an
          // error here, before the cache and before any request.
          const imageFilterCheck = validateImageFilters(imageSearchOptions);
          if (imageFilterCheck.error) {
            throw new NodeOperationError(this.getNode(), imageFilterCheck.error, { itemIndex });
          }
          const imageFilters = imageFilterCheck.filters;
          const imageFiltersSet = hasImageFilters(imageFilters);

          const searchOptions: SearchOptions = {
            safeSearch: getSafeSearchType(imageSearchOptions.safeSearch ?? DEFAULT_PARAMETERS.SAFE_SEARCH),
            locale: imageSearchOptions.region ?? DEFAULT_PARAMETERS.REGION,
          };


          // `maxResults` belongs in the key even though it is not a search option.
          // The results are cut to it before they are cached, so without it a
          // cached ten-result answer would be served to a later request for fifty.
          const cacheKey = JSON.stringify({
            operation,
            query: imageQuery,
            options: searchOptions,
            maxResults: imageSearchOptions.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS,
            // Only when one is set, so a search without filters keeps the key it had
            ...(imageFiltersSet ? { filters: imageFilters } : {}),
          });


          // Try to get cached result if cache is enabled
          let result;
          if (enableCache) {
            const cachedResult = getCached<any>(cacheKey);

            if (cachedResult) {
              // Log cache hit if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `Cache hit for image search: ${imageQuery}`,
                  operation,
                  { query: imageQuery, options: searchOptions, cacheKey }
                );
                debugLog?.(logEntry);
              }

              result = cachedResult;
            }
          }

          try {
            // If result is not in cache, execute the search
            if (!result) {
              // Log request attempt if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `Executing image search for: ${imageQuery}`,
                  operation,
                  { query: imageQuery, options: searchOptions, cacheEnabled: enableCache }
                );
                debugLog?.(logEntry);
              }

              // Image search costs a page GET purely to obtain a VQD, then the
              // request that returns the results. The token is reusable, so a
              // stored one skips the first of those - and a request not sent is
              // a request that cannot count towards the rate limit that gets an
              // IP blocked. The token is taken rather than read, so a run that
              // fails cannot leave a bad token behind for the next one; it is
              // written back below only after the request it served worked.
              const storedVqd = takeStoredVqd(imageQuery, BROWSER_USER_AGENT);

              const directImageResults = await directImageSearch(
                this.getNode(),
                imageQuery,
                {
                  locale: searchOptions.locale || DEFAULT_PARAMETERS.REGION,
                  safeSearch: getSafeSearchString(imageSearchOptions.safeSearch ?? DEFAULT_PARAMETERS.SAFE_SEARCH),
                  maxResults: undefined, // Let it fetch all available results
                  filters: imageFilters,
                },
                storedVqd, // undefined when none is held; directImageSearch refetches on a stale one
              );

              // Whatever token the call ended up using is the one worth keeping:
              // if the stored one had gone stale, this is the fresh replacement.
              storeVqd(imageQuery, BROWSER_USER_AGENT, directImageResults.vqd);

              // The result shape every search path shares.
              // source is populated from the page URL (r.source) so that
              // processImageSearchResults can pass it through as a non-empty field.
              result = {
                results: directImageResults.results.map(r => ({
                  title: r.title,
                  image: r.url,
                  thumbnail: r.thumbnail,
                  url: r.source,
                  source: r.source, // page URL where the image appears
                  height: r.height,
                  width: r.width,
                })),
                noResults: directImageResults.results.length === 0,
              };

              // Note: Direct image search doesn't support pagination without VQD token
              // Limit results to what we got from the first request
              const maxResults = imageSearchOptions.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS;
              if (result.results && result.results.length > maxResults) {
                result.results = result.results.slice(0, maxResults);
              }

              // Cache the result if cache is enabled
              if (enableCache && result) {
                setCache(cacheKey, result, cacheTTL);

                // Log cache store if debug is enabled
                if (debugMode) {
                  const logEntry = createLogEntry(
                    LogLevel.INFO,
                    `Cached image search result for: ${imageQuery}`,
                    operation,
                    { query: imageQuery, options: searchOptions, cacheTTL, cacheKey }
                  );
                  debugLog?.(logEntry);
                }
              }
            }

            if (!result || !result.results || !result.results.length) {
              // An empty list with filters set is easy to take for a broken search,
              // so the hint says what was asked and that fewer filters may find more.
              if (imageFiltersSet) {
                const message = `No images matched the filters (${Object.entries(imageFilters).map(([k, v]) => `${k.replace(/Filter$/, '')}: ${v}`).join(', ')}). Remove a filter to widen the search.`;
                this.logger.warn(message, { query: imageQuery });
                if (typeof this.addExecutionHints === 'function') {
                  this.addExecutionHints({ message, type: 'warning', location: 'outputPane' });
                }
              }
              // Log empty results if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `No results found for image search query: ${imageQuery}`,
                  operation,
                  { query: imageQuery, options: searchOptions }
                );
                debugLog?.(logEntry);
              }

              results = [{
                json: {
                  success: true,
                  query: imageQuery,
                  count: 0,
                  results: [],
                  ...(imageFiltersSet ? { filtersRequested: imageFilters } : {}),
                  ...(debugMode ? { requestOptions: searchOptions, fromCache: result !== undefined } : {}),
                },
                pairedItem: {
                  item: itemIndex,
                },
              }];

            } else {
              // Return raw results if requested
              if (imageSearchOptions.returnRawResults || debugMode) {
                results = [{
                  json: {
                    success: true,
                    query: imageQuery,
                    result,
                    ...(imageFiltersSet ? { filtersRequested: imageFilters } : {}),
                    ...(debugMode ? { requestOptions: searchOptions, fromCache: result !== undefined } : {}),
                  },
                  pairedItem: {
                    item: itemIndex,
                  },
                }];
              } else {
                // Process and return the results
                const maxResults = imageSearchOptions.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS;
                results = processImageSearchResults(result.results as any, itemIndex).slice(0, maxResults);

                // Add cache information to the first result if in debug mode
                if (debugMode && results.length > 0) {
                  results[0].json.fromCache = result !== undefined;
                }
              }

            }
          } catch (error) {
            // Create a user-friendly error message
            const errorMessage = parseApiError(error instanceof Error ? error : new Error(String(error)), 'image search');

            // Log detailed error if debug is enabled
            if (debugMode) {
              const logEntry = createLogEntry(
                LogLevel.ERROR,
                `Image search error: ${errorMessage}`,
                operation,
                { query: imageQuery, options: searchOptions },
                error instanceof Error ? error : new Error(String(error))
              );
              debugLog?.(logEntry);
            }

            results = [{
              json: {
                success: false,
                error: errorMessage,
                query: imageQuery,
                ...(debugMode ? {
                  errorDetails: error instanceof Error ? error.stack : String(error),
                  requestOptions: searchOptions,
                } : {}),
              },
              pairedItem: {
                item: itemIndex,
              },
            }];

          }
        }
        else if (operation === DuckDuckGoOperation.SearchNews) {
          // Get news search specific parameters
          const newsQuery = this.getNodeParameter('newsQuery', itemIndex) as string;
          const newsSearchOptions = this.getNodeParameter('newsSearchOptions', itemIndex, {}) as {
            rankingRules?: unknown;
            maxResults?: number;
            safeSearch?: number;
            region?: string;
            returnRawResults?: boolean;
            timePeriod?: string;
            fetchPageContent?: boolean;
            pageContentMaxResults?: number;
            pageContentMaxLength?: number;
            pageContentTimeout?: number;
            includePageMetadata?: boolean;
            pageContentFormat?: unknown;
          };
          if (newsSearchOptions.fetchPageContent) readPageFormat(this.getNode(), itemIndex, newsSearchOptions.pageContentFormat);

          const searchOptions: SearchOptions = {
            safeSearch: getSafeSearchType(newsSearchOptions.safeSearch ?? DEFAULT_PARAMETERS.SAFE_SEARCH),
            locale: newsSearchOptions.region ?? DEFAULT_PARAMETERS.REGION,
            time: getSearchTimeType(newsSearchOptions.timePeriod ?? DEFAULT_PARAMETERS.TIME_PERIOD),
          };


          // Note: maxResults is handled during processing, not in search options
          const maxResults = newsSearchOptions.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS;

          // A bot-challenge or back-off message explains the failure and says when
          // it clears. Held outside the try so the catch can prefer it over the
          // generic primary error, which would otherwise mask it.
          let newsChallengeMessage: string | undefined;

          // `maxResults` belongs in the key even though it is not a search option.
          // It decides how many pages are fetched, so a cached ten-result answer
          // would otherwise be served to a later request for fifty - skipping the
          // pagination loop entirely and returning ten with nothing to show for it.
          const cacheKey = JSON.stringify({
            operation,
            query: newsQuery,
            options: searchOptions,
            maxResults,
          });


          // Try to get cached result if cache is enabled
          let result;
          // Why this answer holds fewer results than asked for, when that is not
          // because DuckDuckGo ran out. Kept beside a cached answer so a cache
          // hit reports it too.
          let shortfall: Shortfall | undefined;
          if (enableCache) {
            const cachedResult = getCached<any>(cacheKey);

            if (cachedResult) {
              // Log cache hit if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `Cache hit for news search: ${newsQuery}`,
                  operation,
                  { query: newsQuery, options: searchOptions, cacheKey }
                );
                debugLog?.(logEntry);
              }

              result = cachedResult;
              shortfall = getCached<Shortfall>(`${cacheKey}|shortfall`);
            }
          }

          try {
            // If result is not in cache, execute the search
            if (!result) {
              // Log request attempt if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `Executing news search for: ${newsQuery}`,
                  operation,
                  { query: newsQuery, options: searchOptions, cacheEnabled: enableCache }
                );
                debugLog?.(logEntry);
              }

              // The back-off must gate the primary call too, not just the
              // fallback: otherwise every execution still sends one request
              // from an IP DuckDuckGo has already blocked.
              const newsCooling = getCooldownReason();
              if (newsCooling) {
                newsChallengeMessage = newsCooling;
                throw new NodeOperationError(this.getNode(), newsCooling, { itemIndex });
              }

              // Execute news search
              result = await searchNews(newsQuery, searchOptions);

              // Paging runs only when Maximum Results was set explicitly.
              if (newsSearchOptions.maxResults !== undefined && result.results && result.results.length > 0) {
                const collected = await collectPages(
                  result,
                  maxResults,
                  (offset, vqd) => searchNews(newsQuery, { ...searchOptions, offset, vqd }),
                  debugMode
                    ? (page, offset) => debugLog?.(createLogEntry(
                      LogLevel.INFO,
                      `Fetching additional news results (page ${page}, offset ${offset}) for: ${newsQuery}`,
                      operation,
                      { query: newsQuery, options: searchOptions, page, offset },
                    ))
                    : undefined,
                );
                result.results = collected.results;
                shortfall = collected.shortfall;
              }

              // Cache the result if cache is enabled. An answer cut short by a
              // failure is never cached: it would be served for the whole TTL
              // without a request, long after the failure had passed. One cut by
              // the page limit is, because every run would hit the same limit.
              if (enableCache && result && !shortfall?.transient) {
                setCache(cacheKey, result, cacheTTL);
                if (shortfall) {
                  setCache(`${cacheKey}|shortfall`, shortfall, cacheTTL);
                }

                // Log cache store if debug is enabled
                if (debugMode) {
                  const logEntry = createLogEntry(
                    LogLevel.INFO,
                    `Cached news search result for: ${newsQuery}`,
                    operation,
                    { query: newsQuery, options: searchOptions, cacheTTL, cacheKey }
                  );
                  debugLog?.(logEntry);
                }
              }
            }

            // A short answer with no explanation is the failure this node exists
            // to avoid. The log is not gated on Debug Mode because the workflow
            // itself sees nothing wrong, and the hint puts it on the canvas.
            if (shortfall && result) {
              const message = `Asked DuckDuckGo for ${maxResults} news results and returned ${result.results.length}: ${shortfall.reason}`;
              this.logger.warn(message, { query: newsQuery });
              if (typeof this.addExecutionHints === 'function') {
                this.addExecutionHints({ message, type: 'warning', location: 'outputPane' });
              }
            }

            if (!result || !result.results || !result.results.length) {
              // Log empty results if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `No results found for news search query: ${newsQuery}`,
                  operation,
                  { query: newsQuery, options: searchOptions }
                );
                debugLog?.(logEntry);
              }

              results = [{
                json: {
                  success: true,
                  query: newsQuery,
                  count: 0,
                  results: [],
                  ...(debugMode ? { requestOptions: searchOptions, fromCache: result !== undefined } : {}),
                },
                pairedItem: {
                  item: itemIndex,
                },
              }];

            } else {
              // Return raw results if requested
              if (newsSearchOptions.returnRawResults || debugMode) {
                results = [{
                  json: {
                    success: true,
                    query: newsQuery,
                    result,
                    ...(debugMode ? { requestOptions: searchOptions, fromCache: result !== undefined } : {}),
                  },
                  pairedItem: {
                    item: itemIndex,
                  },
                }];
              } else {
                // Process and return the results
                const maxResults = newsSearchOptions.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS;
                results = applyRankingRules(
                  processNewsSearchResults(result.results as any, itemIndex),
                  rulesFromOptions(newsSearchOptions.rankingRules),
                ).slice(0, maxResults);

                // Optional, opt-in: enrich the top-N results with extracted page text.
                await enrichWithPageContent(results, newsSearchOptions, debugLog, operation);

                // Add cache information to the first result if in debug mode
                if (debugMode && results.length > 0) {
                  results[0].json.fromCache = result !== undefined;
                }
              }

            }
          } catch (error) {
            // Log the primary failure reason before attempting fallback.
            // Always emitted (not gated by Debug Mode) so the cause is visible
            // in the n8n log even when fallback succeeds and no error item is
            // returned to the workflow.
            this.logger.warn(
              `Primary news search failed: ${error instanceof Error ? error.message : String(error)}`,
              { query: newsQuery },
            );

            // Fall back to the HTML page if the primary request fails
            try {
              const fallbackResult = await fallbackNewsSearch(newsQuery, {
                locale: searchOptions.locale,
                safeSearch: searchOptions.safeSearch,
                time: searchOptions.time,
              });

              if (fallbackResult.challenged && fallbackResult.error) {
                newsChallengeMessage = fallbackResult.error;
              }

              if (fallbackResult.success && fallbackResult.results.length > 0) {
                // Relevance filter: keep only fallback results that contain at least one
                // query token as an exact word token in their title or body.
                //
                // Tokenization uses [a-z0-9]+ so that 'ai' in the query never
                // matches words like 'taiwan', 'said', 'again', 'britain' where 'ai'
                // is only a substring, not a standalone token.
                //
                // Token selection rules for the query:
                //   - extract [a-z0-9]+ words from the lowercased query
                //   - remove 'news' (always appended by fallbackNewsSearch, not user intent)
                //   - keep tokens with length >= 3
                //   - explicitly also keep 'ai' (2-char but a known meaningful term)
                //   - all other 2-char tokens are excluded to avoid noise
                //   - leave out function words, which nearly every description
                //     contains, unless the query has no other words ('The Who')
                const EXPLICIT_SHORT_TOKENS = new Set(['ai']);

                const tokenize = (value: string): string[] =>
                  (value.toLowerCase().match(/[a-z0-9]+/g) || []);

                const queryWords = tokenize(newsQuery)
                  .filter(t => t !== 'news' && (t.length >= 3 || EXPLICIT_SHORT_TOKENS.has(t)));
                const contentWords = queryWords.filter(t => !FUNCTION_WORDS.has(t));
                const queryTokens = contentWords.length > 0 ? contentWords : queryWords;

                const relevantResults = queryTokens.length === 0
                  ? fallbackResult.results
                  : fallbackResult.results.filter(item => {
                      const candidateTokens = new Set(
                        tokenize(`${item.title || ''} ${item.body || ''}`)
                      );
                      return queryTokens.some(tok => candidateTokens.has(tok));
                    });

                if (relevantResults.length > 0) {
                  // Convert fallback results to news search format
                  const newsResults = relevantResults.map(item => ({
                    date: null, // fallback has no real publication date; Date.now() would be wrong (ms vs seconds)
                    title: item.title,
                    excerpt: item.body || null, // processNewsSearchResults reads description from excerpt
                    body: item.body,
                    url: item.href,
                    image: '',
                    syndicate: 'DuckDuckGo Fallback', // visible label via field that processor reads
                    isFallback: true,
                  }));

                  // Rules apply to fallback results too: which site a result
                  // came from does not depend on which path fetched it.
                  results = applyRankingRules(
                    processNewsSearchResults(newsResults, itemIndex),
                    rulesFromOptions(newsSearchOptions.rankingRules),
                  ).slice(0, newsSearchOptions.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS);
                  // Optional, opt-in: enrich fallback results too.
                  await enrichWithPageContent(results, newsSearchOptions, debugLog, operation);
                }
                // If relevantResults is empty, fall through to the error-item path below
                // so the caller gets a meaningful signal instead of silence.
              }
            } catch (fallbackError) {
              this.logger.warn(
                `Fallback news search also failed: ${fallbackError instanceof Error ? fallbackError.message : String(fallbackError)}`,
              );
            }

            // Only emit the error item when the fallback also produced nothing
            if (results.length === 0) {
              // Create a user-friendly error message
              const errorMessage = newsChallengeMessage
                ?? parseApiError(error instanceof Error ? error : new Error(String(error)), 'news search');

              // Log detailed error if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.ERROR,
                  `News search error: ${errorMessage}`,
                  operation,
                  { query: newsQuery, options: searchOptions },
                  error instanceof Error ? error : new Error(String(error))
                );
                debugLog?.(logEntry);
              }

              results = [{
                json: {
                  success: false,
                  error: errorMessage,
                  query: newsQuery,
                  ...(debugMode ? {
                    errorDetails: error instanceof Error ? error.stack : String(error),
                    requestOptions: searchOptions,
                  } : {}),
                },
                pairedItem: {
                  item: itemIndex,
                },
              }];

            }
          }
        }
        else if (operation === DuckDuckGoOperation.SearchVideos) {
          // Get video search specific parameters
          const videoQuery = this.getNodeParameter('videoQuery', itemIndex) as string;
          const videoSearchOptions = this.getNodeParameter('videoSearchOptions', itemIndex, {}) as {
            rankingRules?: unknown;
            maxResults?: number;
            safeSearch?: number;
            region?: string;
            returnRawResults?: boolean;
            timeFilter?: unknown;
            durationFilter?: unknown;
          };

          const videoFilterCheck = validateVideoFilters(videoSearchOptions);
          if (videoFilterCheck.error) {
            throw new NodeOperationError(this.getNode(), videoFilterCheck.error, { itemIndex });
          }
          const videoFilters = videoFilterCheck.filters;
          const videoFiltersSet = Object.keys(videoFilters).length > 0;

          const searchOptions: SearchOptions = {
            safeSearch: getSafeSearchType(videoSearchOptions.safeSearch ?? DEFAULT_PARAMETERS.SAFE_SEARCH),
            locale: videoSearchOptions.region ?? DEFAULT_PARAMETERS.REGION,
            // Only when set: the cache key and the request of a search without filters stay as they were
            ...(videoFiltersSet ? { videoFilters } : {}),
          };

          // Note: maxResults is handled during processing, not in search options
          const maxResults = videoSearchOptions.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS;


          // `maxResults` belongs in the key even though it is not a search option.
          // It decides how many pages are fetched, so a cached ten-result answer
          // would otherwise be served to a later request for fifty - skipping the
          // pagination loop entirely and returning ten with nothing to show for it.
          const cacheKey = JSON.stringify({
            operation,
            query: videoQuery,
            options: searchOptions,
            maxResults,
          });


          // Try to get cached result if cache is enabled
          let result;
          // Why this answer holds fewer results than asked for, when that is not
          // because DuckDuckGo ran out. Kept beside a cached answer so a cache
          // hit reports it too.
          let shortfall: Shortfall | undefined;
          if (enableCache) {
            const cachedResult = getCached<any>(cacheKey);

            if (cachedResult) {
              // Log cache hit if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `Cache hit for video search: ${videoQuery}`,
                  operation,
                  { query: videoQuery, options: searchOptions, cacheKey }
                );
                debugLog?.(logEntry);
              }

              result = cachedResult;
              shortfall = getCached<Shortfall>(`${cacheKey}|shortfall`);
            }
          }

          // Held outside the try so the catch can prefer it over the generic
          // primary error (see the News branch for the reasoning).
          let videoChallengeMessage: string | undefined;

          try {
            // If result is not in cache, execute the search
            if (!result) {
              // Log request attempt if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `Executing video search for: ${videoQuery}`,
                  operation,
                  { query: videoQuery, options: searchOptions, cacheEnabled: enableCache }
                );
                debugLog?.(logEntry);
              }

              const videoCooling = getCooldownReason();
              if (videoCooling) {
                videoChallengeMessage = videoCooling;
                throw new NodeOperationError(this.getNode(), videoCooling, { itemIndex });
              }

              // Execute video search
              result = await searchVideos(videoQuery, searchOptions);

              // Paging runs only when Maximum Results was set explicitly.
              if (videoSearchOptions.maxResults !== undefined && result.results && result.results.length > 0) {
                const collected = await collectPages(
                  result,
                  maxResults,
                  (offset, vqd) => searchVideos(videoQuery, { ...searchOptions, offset, vqd }),
                  debugMode
                    ? (page, offset) => debugLog?.(createLogEntry(
                      LogLevel.INFO,
                      `Fetching additional video results (page ${page}, offset ${offset}) for: ${videoQuery}`,
                      operation,
                      { query: videoQuery, options: searchOptions, page, offset },
                    ))
                    : undefined,
                );
                result.results = collected.results;
                shortfall = collected.shortfall;
              }

              // Cache the result if cache is enabled. An answer cut short by a
              // failure is never cached: it would be served for the whole TTL
              // without a request, long after the failure had passed. One cut by
              // the page limit is, because every run would hit the same limit.
              if (enableCache && result && !shortfall?.transient) {
                setCache(cacheKey, result, cacheTTL);
                if (shortfall) {
                  setCache(`${cacheKey}|shortfall`, shortfall, cacheTTL);
                }

                // Log cache store if debug is enabled
                if (debugMode) {
                  const logEntry = createLogEntry(
                    LogLevel.INFO,
                    `Cached video search result for: ${videoQuery}`,
                    operation,
                    { query: videoQuery, options: searchOptions, cacheTTL, cacheKey }
                  );
                  debugLog?.(logEntry);
                }
              }
            }

            // A short answer with no explanation is the failure this node exists
            // to avoid. The log is not gated on Debug Mode because the workflow
            // itself sees nothing wrong, and the hint puts it on the canvas.
            if (shortfall && result) {
              const message = `Asked DuckDuckGo for ${maxResults} video results and returned ${result.results.length}: ${shortfall.reason}`;
              this.logger.warn(message, { query: videoQuery });
              if (typeof this.addExecutionHints === 'function') {
                this.addExecutionHints({ message, type: 'warning', location: 'outputPane' });
              }
            }

            if (!result || !result.results || !result.results.length) {
              // Log empty results if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.INFO,
                  `No results found for video search query: ${videoQuery}`,
                  operation,
                  { query: videoQuery, options: searchOptions }
                );
                debugLog?.(logEntry);
              }

              if (videoFiltersSet) {
                const message = `No videos matched the filters (${Object.entries(videoFilters).map(([k, v]) => `${k.replace(/Filter$/, '')}: ${v}`).join(', ')}). Remove a filter to widen the search.`;
                this.logger.warn(message, { query: videoQuery });
                if (typeof this.addExecutionHints === 'function') {
                  this.addExecutionHints({ message, type: 'warning', location: 'outputPane' });
                }
              }

              results = [{
                json: {
                  success: true,
                  query: videoQuery,
                  count: 0,
                  results: [],
                  ...(videoFiltersSet ? { filtersRequested: videoFilters } : {}),
                  ...(debugMode ? { requestOptions: searchOptions, fromCache: result !== undefined } : {}),
                },
                pairedItem: {
                  item: itemIndex,
                },
              }];

            } else {
              // Return raw results if requested
              if (videoSearchOptions.returnRawResults || debugMode) {
                results = [{
                  json: {
                    success: true,
                    query: videoQuery,
                    result,
                    ...(videoFiltersSet ? { filtersRequested: videoFilters } : {}),
                    ...(debugMode ? { requestOptions: searchOptions, fromCache: result !== undefined } : {}),
                  },
                  pairedItem: {
                    item: itemIndex,
                  },
                }];
              } else {
                // Process and return the results
                const maxResults = videoSearchOptions.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS;
                results = applyRankingRules(
                  processVideoSearchResults(result.results as any, itemIndex),
                  rulesFromOptions(videoSearchOptions.rankingRules),
                ).slice(0, maxResults);

                // Add cache information to the first result if in debug mode
                if (debugMode && results.length > 0) {
                  results[0].json.fromCache = result !== undefined;
                }
              }

            }
          } catch (error) {
            // Always emitted, matching the news path: when the fallback below
            // succeeds, no error reaches the workflow and this log is the only
            // place the primary failure is visible.
            this.logger.warn(
              `Primary video search failed: ${error instanceof Error ? error.message : String(error)}`,
              { query: videoQuery },
            );

            // Fall back to the HTML page if the primary request fails. Not when
            // filters are set: that page cannot apply them, and unfiltered web
            // links would pass for filtered videos.
            try {
              const fallbackResult = videoFiltersSet ? { success: false, noResults: true, results: [] } as FallbackSearchResponse : await fallbackVideoSearch(videoQuery, {
                locale: searchOptions.locale,
                safeSearch: searchOptions.safeSearch,
              });

              if (fallbackResult.challenged && fallbackResult.error) {
                videoChallengeMessage = fallbackResult.error;
              }

              if (fallbackResult.success && fallbackResult.results.length > 0) {
                // Convert fallback results to video search format
                const videoResults = fallbackResult.results.map(item => ({
                  content: item.href,
                  url: item.href, // ensure url field is present for processVideoSearchResults
                  description: item.body,
                  duration: '',
                  embed_html: '',
                  embed_url: item.href,
                  image_token: '',
                  images: {
                    large: '',
                    medium: '',
                    motion: '',
                    small: '',
                  },
                  provider: 'DuckDuckGo Fallback',
                  published: '',
                  publisher: 'DuckDuckGo Fallback', // visible label via field that processor reads
                  statistics: { viewCount: 0 },
                  title: item.title,
                  uploader: 'Web',
                  isFallback: true,
                }));

                // Rules apply to fallback results too: which site a result came
                // from does not depend on which path fetched it.
                results = applyRankingRules(
                  processVideoSearchResults(videoResults, itemIndex),
                  rulesFromOptions(videoSearchOptions.rankingRules),
                ).slice(0, videoSearchOptions.maxResults ?? DEFAULT_PARAMETERS.MAX_RESULTS);

                // Leave fallback results populated; the error item below is only emitted if fallback produced no results.
              }
            } catch (fallbackError) {
              this.logger.warn(
                `Fallback video search also failed: ${fallbackError instanceof Error ? fallbackError.message : String(fallbackError)}`,
              );
            }

            // Only emit the error item when the fallback also produced nothing
            if (results.length === 0) {
              // Create a user-friendly error message
              const errorMessage = videoChallengeMessage
                ?? parseApiError(error instanceof Error ? error : new Error(String(error)), 'video search');

              // Log detailed error if debug is enabled
              if (debugMode) {
                const logEntry = createLogEntry(
                  LogLevel.ERROR,
                  `Video search error: ${errorMessage}`,
                  operation,
                  { query: videoQuery, options: searchOptions },
                  error instanceof Error ? error : new Error(String(error))
                );
                debugLog?.(logEntry);
              }

              results = [{
                json: {
                  success: false,
                  error: errorMessage,
                  query: videoQuery,
                  ...(debugMode ? {
                    errorDetails: error instanceof Error ? error.stack : String(error),
                    requestOptions: searchOptions,
                  } : {}),
                },
                pairedItem: {
                  item: itemIndex,
                },
              }];

            }
          }
        }
        else if (operation === DuckDuckGoOperation.ExtractContent) {
          const url = this.getNodeParameter('url', itemIndex) as string;
          if (!url || url.trim() === '') {
            throw new NodeOperationError(
              this.getNode(),
              'URL is required for the Extract Page Content operation',
              { itemIndex }
            );
          }

          const extractOptions = this.getNodeParameter('extractOptions', itemIndex, {}) as {
            pageContentMaxLength?: number;
            pageContentTimeout?: number;
            includePageMetadata?: boolean;
            pageContentFormat?: unknown;
            pageContentStart?: unknown;
          };

          // An expression or an AI Agent can hand over a digit string or nothing
          const rawStart = extractOptions.pageContentStart ?? 0;
          const start = typeof rawStart === 'number'
            ? rawStart
            : typeof rawStart === 'string' && /^\d*$/.test(rawStart.trim()) ? Number(rawStart) : NaN;
          if (!Number.isInteger(start) || start < 0) {
            throw new NodeOperationError(
              this.getNode(),
              `Start Character must be a whole number of 0 or more, got "${String(rawStart)}"`,
              { itemIndex }
            );
          }

          const format = readPageFormat(this.getNode(), itemIndex, extractOptions.pageContentFormat);

          const pc = await fetchPageContent(url.trim(), {
            maxLength: extractOptions.pageContentMaxLength ?? 2000,
            timeout: extractOptions.pageContentTimeout ?? 8000,
            format,
            ...(start > 0 ? { start } : {}),
          });

          const json: IDataObject = {
            url: url.trim(),
            content: pc.content,
            sourceType: 'pageContent',
          };
          if (pc.truncated) {
            json.pageContentTruncated = true;
          }
          if (pc.nextStart !== undefined) {
            json.pageContentNextStart = pc.nextStart;
          }
          if ((pc.truncated || start > 0) && pc.length !== undefined) {
            json.pageContentLength = pc.length;
          }
          if (pc.error) {
            json.error = pc.error;
          }
          if (extractOptions.includePageMetadata && pc.meta) {
            if (pc.meta.title) json.title = pc.meta.title;
            if (pc.meta.author) json.author = pc.meta.author;
            if (pc.meta.published) json.published = pc.meta.published;
            if (pc.meta.excerpt) json.excerpt = pc.meta.excerpt;
            if (pc.meta.siteName) json.siteName = pc.meta.siteName;
            if (pc.meta.modified) json.modified = pc.meta.modified;
            if (pc.meta.language) json.language = pc.meta.language;
          }

          results = [{ json, pairedItem: { item: itemIndex } }];
        }
        else if (operation === DuckDuckGoOperation.InstantAnswer) {
          const query = this.getNodeParameter('instantAnswerQuery', itemIndex) as string;
          if (!query || query.trim() === '') {
            throw new NodeOperationError(
              this.getNode(),
              'Query is required for the Instant Answer operation',
              { itemIndex }
            );
          }

          const ia = await getInstantAnswer(query.trim(), { timeout: 8000 });

          const json: IDataObject = {
            query: query.trim(),
            heading: ia.heading,
            abstract: ia.abstract,
            abstractSource: ia.abstractSource,
            abstractURL: ia.abstractURL,
            answer: ia.answer,
            answerType: ia.answerType,
            definition: ia.definition,
            definitionSource: ia.definitionSource,
            definitionURL: ia.definitionURL,
            image: ia.image,
            type: ia.type,
            relatedTopics: ia.relatedTopics,
            ...(ia.entity ? { entity: ia.entity } : {}),
            ...(ia.officialWebsite ? { officialWebsite: ia.officialWebsite } : {}),
            ...(ia.infobox ? { infobox: ia.infobox } : {}),
            sourceType: 'instantAnswer',
          } as IDataObject;
          if (ia.error) {
            json.error = ia.error;
          }

          results = [{ json, pairedItem: { item: itemIndex } }];
        }
        else if (operation === DuckDuckGoOperation.Autocomplete) {
          const partialQuery = this.getNodeParameter('autocompleteQuery', itemIndex) as string;
          if (!partialQuery || partialQuery.trim() === '') {
            throw new NodeOperationError(
              this.getNode(),
              'Partial Query is required for the Search Suggestions operation',
              { itemIndex }
            );
          }

          const acOptions = this.getNodeParameter('autocompleteOptions', itemIndex, {}) as {
            maxResults?: number;
            region?: string;
            splitIntoItems?: boolean;
          };

          const ac = await getAutocomplete(partialQuery.trim(), {
            maxResults: acOptions.maxResults ?? 10,
            region: acOptions.region ?? DEFAULT_PARAMETERS.REGION,
            timeout: 8000,
          });

          // One item per suggestion is the shape most workflows want when the
          // suggestions are fanned out; the default keeps them together so a
          // single execution maps to a single item.
          if (acOptions.splitIntoItems && ac.suggestions.length > 0) {
            results = ac.suggestions.map((suggestion, position) => ({
              json: {
                query: partialQuery.trim(),
                suggestion,
                position: position + 1,
                sourceType: 'autocomplete',
              } as IDataObject,
              pairedItem: { item: itemIndex },
            }));
          } else {
            const json: IDataObject = {
              query: partialQuery.trim(),
              suggestions: ac.suggestions,
              count: ac.suggestions.length,
              sourceType: 'autocomplete',
            };
            if (ac.error) {
              json.error = ac.error;
            }
            results = [{ json, pairedItem: { item: itemIndex } }];
          }
        }
        else {
          throw new NodeOperationError(
            this.getNode(),
            `The operation "${operation}" is not supported!`,
            { itemIndex }
          );
        }

        returnData.push(...results);
      } catch (error) {
        // Check error handling preference
        const errorHandling = this.getNodeParameter('errorHandling', itemIndex, 'continueOnFail') as string;
        const debugMode = this.getNodeParameter('debugMode', itemIndex, false) as boolean;
        const operation = this.getNodeParameter('operation', itemIndex, 'unknown') as string;

        if (errorHandling === 'continueOnFail' || this.continueOnFail()) {
          // Create a user-friendly error message
          const errorMessage = parseApiError(error instanceof Error ? error : new Error(String(error)), operation);

          // Log the error in structured format
          if (debugMode) {
            const logEntry = createLogEntry(
              LogLevel.ERROR,
              `Operation failed: ${errorMessage}`,
              operation,
              {},
              error instanceof Error ? error : new Error(String(error))
            );
            debugLog?.(logEntry);
          }

          returnData.push({
            json: {
              // The input first, so that a field of the input called success, error or
              // operation (the output of an earlier DuckDuckGo node has success) cannot
              // turn the failure into a success.
              // getInputData takes the index of an input, not of an item: asking it for
              // item 1 returned nothing and this line threw, failing every item.
              ...items[itemIndex].json,
              success: false,
              error: errorMessage,
              operation,
              ...(debugMode ? {
                errorDetails: error instanceof Error ? error.stack : String(error)
              } : {}),
            },
            pairedItem: {
              item: itemIndex,
            },
          });
          continue;
        }

        // If we should break on errors, throw NodeOperationError
        if (debugMode) {
          const logEntry = createLogEntry(
            LogLevel.ERROR,
            `Breaking execution due to error: ${error instanceof Error ? error.message : String(error)}`,
            operation,
            {},
            error instanceof Error ? error : new Error(String(error))
          );
          debugLog?.(logEntry);
        }


        // An error the search helpers already shaped carries the status code and
        // the response body. Re-wrapping it would keep only the message, so the
        // HTTP context the n8n UI shows would be lost right at the end.
        if (error instanceof NodeApiError) {
          throw error;
        }

        throw new NodeOperationError(this.getNode(), error, { itemIndex });
      }
    }

    return [returnData];
  }
}
