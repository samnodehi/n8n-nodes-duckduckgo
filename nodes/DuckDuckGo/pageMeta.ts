/**
 * What a page says about itself in its head: title, author, dates and so on.
 * Readability gives these only for articles; documentation, product and
 * listing pages declare them just as well.
 */

import { parseHTML } from 'linkedom';
import { findTagEnd } from './htmlScan';

export interface PageMeta {
  /** Article title. */
  title?: string;
  /** Author / byline. */
  author?: string;
  /** Short excerpt or description. */
  excerpt?: string;
  /** Published time as reported by the page. */
  published?: string;
  /** Time of the last change as reported by the page. */
  modified?: string;
  /** Site name. */
  siteName?: string;
  /** Language code from <html lang>. */
  language?: string;
}

/** Only this much of a page is searched for its head and for JSON-LD, which can also sit in the body. */
const SEARCH_LIMIT = 500_000;

const HEAD_ELEMENTS = new Set(['html', 'head', 'title', 'meta', 'link', 'base']);
/** Elements whose content is not markup of the head: what looks like a tag in a script is text. */
const SKIPPED_ELEMENTS = new Set(['script', 'style', 'noscript', 'template']);

/**
 * The head of a page without its comments and scripts. HTML allows leaving out
 * </head> and <body>; the head then ends at the first element that cannot be in one.
 */
export function headOf(html: string): string {
  const page = html.slice(0, SEARCH_LIMIT);
  // ASCII only: toLowerCase can change the length of a text
  const lower = page.replace(/[A-Z]+/g, (s) => s.toLowerCase());
  const tags = /<!--|<(\/?[a-z][a-z0-9-]*)/g;
  let head = '';
  let from = 0;
  let implied: string | undefined;
  for (let match = tags.exec(lower); match; match = tags.exec(lower)) {
    const [text, tag] = match;
    const name = tag ?? '';
    if (name === '/head' || name === 'body') return head + page.slice(from, match.index);
    if (text === '<!--' || SKIPPED_ELEMENTS.has(name) || name === 'title') {
      const close = text === '<!--' ? '-->' : `</${name}`;
      const end = lower.indexOf(close, match.index + text.length);
      if (end === -1) return implied ?? head + page.slice(from, match.index);
      if (name !== 'title') {
        head += page.slice(from, match.index);
        from = text === '<!--' ? end + close.length : Math.max(end, lower.indexOf('>', end) + 1);
      }
      tags.lastIndex = end + close.length;
    } else {
      if (implied === undefined && !HEAD_ELEMENTS.has(name.replace('/', ''))) implied = head + page.slice(from, match.index);
      // Past the attributes: a description can hold the text "<body>"
      const end = findTagEnd(lower, match.index + text.length);
      if (end === -1) return implied ?? head + page.slice(from, match.index);
      tags.lastIndex = end;
    }
  }
  return implied ?? head + page.slice(from);
}

/** The text of each JSON-LD script. A search per step and not one expression, which hostile markup makes quadratic. */
function jsonLdTexts(html: string): string[] {
  const page = html.slice(0, SEARCH_LIMIT);
  const texts: string[] = [];
  const open = /<script\b[^<>]*>/gi;
  for (let match = open.exec(page); match; match = open.exec(page)) {
    const close = /<\/script/gi;
    close.lastIndex = open.lastIndex;
    const end = close.exec(page);
    if (!end) break;
    if (/\bapplication\/ld\+json\b/i.test(match[0])) texts.push(page.slice(open.lastIndex, end.index));
    open.lastIndex = close.lastIndex;
  }
  return texts;
}

/**
 * The objects a page describes itself with. Nested ones are left out: they
 * describe other things, such as the articles of a list.
 */
function jsonLdNodes(html: string): Array<Record<string, any>> {
  const nodes: Array<Record<string, any>> = [];
  for (const json of jsonLdTexts(html)) {
    try {
      const data = JSON.parse(json);
      for (const entry of Array.isArray(data) ? data : [data]) {
        nodes.push(...(Array.isArray(entry?.['@graph']) ? entry['@graph'] : [entry]));
      }
    } catch {
      // Broken JSON-LD is common and says nothing about the rest of the page
    }
  }
  return nodes.filter((node) => node && typeof node === 'object');
}

/** The value all nodes that have one agree on; several different ones belong to a list, not to the page. */
function agreed(values: unknown[]): string | undefined {
  const texts = new Set(values.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim()));
  return texts.size === 1 ? [...texts][0] : undefined;
}

/** Never throws; fields the page does not declare are absent. */
export function readPageMeta(html: string): PageMeta {
  try {
    const head = headOf(html).replace(/^\s*(?:<!doctype\b[^<>]*>\s*)?(?:<html\b[^<>]*>\s*)?(?:<head\b[^<>]*>)?/i, '');
    const { document } = parseHTML(`<!doctype html><html><head>${head}</head><body></body></html>`) as any;

    const declared = new Map<string, string>();
    for (const tag of document.querySelectorAll('meta')) {
      const name = String(tag.getAttribute('property') ?? tag.getAttribute('name') ?? tag.getAttribute('itemprop') ?? '').toLowerCase();
      const content = String(tag.getAttribute('content') ?? '').replace(/\s+/g, ' ').trim();
      if (name && content && !declared.has(name)) declared.set(name, content);
    }
    const first = (...names: string[]) => names.map((name) => declared.get(name)).find((value) => value !== undefined);

    const nodes = jsonLdNodes(html);
    // An author can be given as the address of a profile, which is not a name
    const isName = (text: unknown): text is string => typeof text === 'string' && text.trim() !== '' && !/^https?:\/\//i.test(text.trim());
    const authors = nodes.map((node) =>
      (Array.isArray(node.author) ? node.author : [node.author]).map((a: any) => (typeof a === 'string' ? a : a?.name)).filter(isName).join(', '),
    );
    const author =
      ['author', 'article:author', 'parsely-author', 'dc.creator'].map((name) => declared.get(name)).find(isName) ?? agreed(authors);

    const meta: PageMeta = {
      title: first('og:title', 'twitter:title') ?? String(document.querySelector('title')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
      author,
      excerpt: first('description', 'og:description', 'twitter:description'),
      published:
        first('article:published_time', 'datepublished', 'parsely-pub-date', 'citation_publication_date', 'dc.date', 'date') ??
        agreed(nodes.map((node) => node.datePublished)),
      modified: first('article:modified_time', 'datemodified', 'last-modified') ?? agreed(nodes.map((node) => node.dateModified)),
      siteName: first('og:site_name', 'application-name'),
      language: html.slice(0, 5000).match(/<html\b[^>]*?\slang\s*=\s*["']?([a-z]{2,3}(?:-[a-z0-9]{2,8})*)\b/i)?.[1],
    };
    for (const key of Object.keys(meta) as Array<keyof PageMeta>) {
      if (!meta[key]) delete meta[key];
    }
    return meta;
  } catch {
    return {};
  }
}
