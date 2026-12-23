/**
 * Reading DuckDuckGo's HTML results page. Web Search and the News/Video
 * fallback get the same page, so both read it here.
 */

import { decode } from 'html-entities';

export interface DirectSearchResult {
  title: string;
  url: string;
  description: string;
}

/**
 * The text of a title or snippet. Tags go before entities are decoded: the page
 * writes a literal tag as `&lt;div&gt;`, and decoding first would remove it as
 * if it were markup.
 */
export function cleanText(html: string): string {
  return decode(html.replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns true if the parsed URL belongs to a known ad or tracker destination
 * that must be dropped from search results.
 * Hostname comparisons use toLowerCase() for safety.
 */
function isBlockedAdUrl(u: URL): boolean {
  const host = u.hostname.toLowerCase();
  if (host === 'duckduckgo.com' && u.pathname === '/y.js') return true;
  if ((host === 'bing.com' || host.endsWith('.bing.com')) && u.pathname === '/aclick') return true;
  if (u.searchParams.has('ad_provider') || u.searchParams.has('ad_type') || u.searchParams.has('ad_domain')) return true;
  return false;
}

/**
 * Normalise a URL extracted from DuckDuckGo search HTML.
 *
 * Returns null   → caller must discard this result (ad or unresolvable redirect).
 * Returns string → the clean, final destination URL.
 *
 * Handles:
 *   - Escaped attribute values (?a=1&amp;b=2) → ?a=1&b=2
 *   - Protocol-relative hrefs (//host/path) → https:host/path  (no double-slash)
 *   - duckduckgo.com/y.js              → null  (JS ad redirect)
 *   - bing.com/aclick                   → null  (Bing ad click tracker)
 *   - ?ad_provider / ?ad_type / ?ad_domain params → null  (DDG ad params)
 *   - duckduckgo.com/l/?uddg=<encoded>  → decoded final destination URL
 *     • URLSearchParams.get() already decodes the value once — no second
 *       decodeURIComponent() call is made, which would corrupt percent-encoded
 *       characters in the target URL (e.g. ?q=100%25+AI → ?q=100%+AI).
 *     • The extracted target is validated with new URL(), must be http/https,
 *       and is re-checked for ad/tracker patterns before being returned.
 */
export function normaliseDdgUrl(raw: string): string | null {
  if (!raw) return null;
  // An attribute value is escaped: a link with two parameters reads ?a=1&amp;b=2
  const value = decode(raw, { scope: 'attribute' });
  // Resolve protocol-relative hrefs so URL constructor can parse them.
  // Use 'https:' + value (which already starts with '//') — not 'https://' + value.
  const href = value.startsWith('//') ? `https:${value}` : value;
  if (!href.startsWith('http://') && !href.startsWith('https://')) return null;
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if (isBlockedAdUrl(u)) return null;
  // Unwrap DDG organic redirect wrapper → extract and validate the real destination.
  if (u.hostname.toLowerCase() === 'duckduckgo.com' && u.pathname === '/l/') {
    // URLSearchParams.get() decodes percent-encoding exactly once.
    // Do NOT call decodeURIComponent() again on the result.
    const uddg = u.searchParams.get('uddg');
    if (!uddg) return null;
    let target: URL;
    try { target = new URL(uddg); } catch { return null; }
    if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;
    // Re-run ad/tracker check on the decoded destination.
    if (isBlockedAdUrl(target)) return null;
    return uddg;
  }
  return href;
}

/**
 * The organic results of a page, in order, without ads.
 *
 * @returns `containers` is the number of result blocks found, also those that
 *   were dropped: zero means the page has no results or is not a results page.
 */
export function parseWebResults(html: string, maxResults?: number): { results: DirectSearchResult[]; containers: number } {
  const results: DirectSearchResult[] = [];
  const sections = html.split(/<div[^>]*class="[^"]*result results_links[^"]*"[^>]*>/).slice(1);

  for (const section of sections) {
    const titleMatch = section.match(/<h2[^>]*class="result__title"[^>]*>[\s\S]*?<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/);
    const snippetMatch = section.match(/<a[^>]*class="result__snippet"[^>]*href="[^"]*"[^>]*>([\s\S]*?)<\/a>/);
    // Null for an ad or a redirect that leads nowhere
    const url = titleMatch ? normaliseDdgUrl(titleMatch[1]) : null;
    if (!titleMatch || !titleMatch[2] || !url) continue;

    results.push({ title: cleanText(titleMatch[2]), url, description: cleanText(snippetMatch?.[1] ?? '') });
    if (maxResults && results.length >= maxResults) break;
  }

  return { results, containers: sections.length };
}
