/**
 * Direct DuckDuckGo HTML-Lite fallback search for News and Video operations.
 * The page is read as Web Search reads it (resultHtml.ts). Requests go only to
 * html.duckduckgo.com — no third-party search APIs are used.
 */

import { SearchOptions } from './types';

import axios from 'axios';
import { BROWSER_USER_AGENT } from './constants';
import { isChallengePage, createChallengeError } from './challengeDetection';
import { getCooldownReason } from './challengeCooldown';
import { parseWebResults } from './resultHtml';

export interface FallbackSearchResult {
  title: string;
  href: string;
  body: string;
}

export interface FallbackSearchResponse {
  success: boolean;
  noResults: boolean;
  results: FallbackSearchResult[];
  vqd?: string;
  error?: string;
  /** True when DuckDuckGo answered with its bot-detection challenge page. */
  challenged?: boolean;
}

/**
 * Fallback search using DuckDuckGo HTML Lite API
 * Used when the News or Video request fails; parses the HTML page with regexes
 */
export async function fallbackWebSearch(
  query: string,
  options: SearchOptions = {}
): Promise<FallbackSearchResponse> {
  // The block is IP-scoped, so a fallback request during the back-off window
  // would hit the same wall and prolong it.
  const cooling = getCooldownReason();
  if (cooling) {
    return { success: false, noResults: true, results: [], challenged: true, error: cooling };
  }

  try {
    const searchUrl = 'https://html.duckduckgo.com/html/';

    // Safe search goes in `kp` (1 strict, -1 moderate, -2 off), as
    // directWebSearch sends it. This used to put the setting in `s`, which
    // DuckDuckGo's search endpoints use for the result offset, so no level was
    // ever applied on this path and Strict (0) went out as the word 'moderate'.
    // The values are the library's SafeSearchType: STRICT 0, MODERATE -1, OFF -2.
    const kp = options.safeSearch === 0 ? '1' : options.safeSearch === -2 ? '-2' : '-1';

    const params = new URLSearchParams({
      q: query,
      kl: options.locale || 'us-en',
      kp,
      df: options.time || '',
    });

    const response = await axios.get(`${searchUrl}?${params.toString()}`, {
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate, br',
        'DNT': '1',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
      },
      timeout: 10000,
    });

    const results: FallbackSearchResult[] = parseWebResults(String(response.data)).results.map(
      ({ title, url, description }) => ({ title, href: url, body: description }),
    );

    // A challenge page parses to zero results. Report it instead of letting it
    // masquerade as "no results": the block is scoped to this IP, so retrying
    // another DuckDuckGo host would only add load and prolong it.
    if (results.length === 0 && isChallengePage(response.data)) {
      return {
        success: false,
        noResults: true,
        results: [],
        challenged: true,
        error: createChallengeError('fallback search', response.status).userMessage,
      };
    }

    // Check if no results found
    const noResultsIndicator = response.data.includes('no-results') || results.length === 0;

    return {
      success: true,
      noResults: noResultsIndicator,
      results,
    };

  } catch (error) {
    return {
      success: false,
      noResults: true,
      results: [],
      error: `Fallback search failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

/**
 * Fallback news search using DuckDuckGo
 */
export async function fallbackNewsSearch(
  query: string,
  options: SearchOptions = {}
): Promise<FallbackSearchResponse> {
  try {
    // Append 'news' to bias DuckDuckGo's HTML-Lite ranking toward news content.
    // The user query is always the dominant term. Hard-coded site: filters were removed
    // because the OR operator caused BBC/CNN results to appear regardless of the query.
    const newsQuery = `${query} news`;
    return await fallbackWebSearch(newsQuery, options);

  } catch (error) {
    return {
      success: false,
      noResults: true,
      results: [],
      error: `Fallback news search failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

/**
 * Fallback video search using DuckDuckGo
 */
export async function fallbackVideoSearch(
  query: string,
  options: SearchOptions = {}
): Promise<FallbackSearchResponse> {
  try {
    // Use web search with video site focus
    const videoQuery = `${query} site:youtube.com OR site:vimeo.com OR site:dailymotion.com`;
    return await fallbackWebSearch(videoQuery, options);

  } catch (error) {
    return {
      success: false,
      noResults: true,
      results: [],
      error: `Fallback video search failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}
