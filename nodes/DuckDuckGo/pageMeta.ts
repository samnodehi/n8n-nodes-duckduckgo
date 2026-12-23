/**
 * What a page says about itself in its head: title, author, dates and so on.
 * Readability gives these only for articles; documentation, product and
 * listing pages declare them just as well.
 */

import { parseHTML } from 'linkedom';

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

/** Only this much is searched for JSON-LD, which can also sit in the body. */
const JSON_LD_SEARCH = 500_000;

const isAddress = (text: string) => /^https?:\/\//i.test(text);

/**
 * The objects a page describes itself with. Nested ones are left out: they
 * describe other things, such as the articles of a list.
 */
function jsonLdNodes(html: string): Array<Record<string, any>> {
  const nodes: Array<Record<string, any>> = [];
  const scripts = html.slice(0, JSON_LD_SEARCH).matchAll(/<script\b[^>]*\bapplication\/ld\+json\b[^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, json] of scripts) {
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
    const headEnd = html.search(/<\/head\s*>|<body\b/i);
    const { document } = parseHTML(`<!doctype html><html>${html.slice(0, headEnd === -1 ? 0 : headEnd).replace(/^[\s\S]*?<html\b[^>]*>/i, '')}</head><body></body></html>`) as any;

    const declared = new Map<string, string>();
    for (const tag of document.querySelectorAll('meta')) {
      const name = String(tag.getAttribute('property') ?? tag.getAttribute('name') ?? tag.getAttribute('itemprop') ?? '').toLowerCase();
      const content = String(tag.getAttribute('content') ?? '').replace(/\s+/g, ' ').trim();
      if (name && content && !declared.has(name)) declared.set(name, content);
    }
    const first = (...names: string[]) => names.map((name) => declared.get(name)).find((value) => value !== undefined);

    const nodes = jsonLdNodes(html);
    const authors = nodes.flatMap((node) => (Array.isArray(node.author) ? node.author : [node.author])).map((a) => (typeof a === 'string' ? a : a?.name));
    const author = first('author', 'article:author', 'parsely-author', 'dc.creator') ?? agreed(authors);

    const meta: PageMeta = {
      title: first('og:title', 'twitter:title') ?? String(document.querySelector('title')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
      author: author && !isAddress(author) ? author : undefined,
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
