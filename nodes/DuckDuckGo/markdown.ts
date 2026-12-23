/** Page HTML as Markdown: headings, lists, tables, code and links stay recognisable. */

import TurndownService from 'turndown';
import { gfm } from '@joplin/turndown-plugin-gfm';

/** The full http(s) address of a link, or undefined for one that leads to no page (`#part`, `mailto:`, `javascript:`). */
function linkTarget(href: string | null, baseUrl: string | undefined): string | undefined {
  const raw = (href ?? '').trim();
  if (raw === '' || raw.startsWith('#')) return undefined;
  try {
    const target = new URL(raw, baseUrl);
    return target.protocol === 'http:' || target.protocol === 'https:' ? target.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * @param html The part of the page to convert, as text: the converter parses it
 *   itself, because it loses tables when it is given nodes of another DOM.
 * @param baseUrl Address that relative links are resolved against.
 */
export function htmlToMarkdown(html: string, baseUrl?: string): string {
  const service = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
  service.use(gfm);
  // Pictures say nothing in text, and inline ones can be megabytes long
  service.addRule('image', { filter: 'img', replacement: () => '' });
  service.remove(['picture', 'script', 'style', 'noscript', 'template', 'iframe', 'video', 'audio', 'canvas']);
  // The converter fences only <pre><code>; without a fence the text of a bare <pre> would read as markup
  service.addRule('preformatted', {
    filter: (node) => node.nodeName === 'PRE' && node.firstChild?.nodeName !== 'CODE',
    replacement: (_content, node) => {
      const text = (node.textContent ?? '').replace(/^\n|\n$/g, '');
      const longestRun = Math.max(2, ...(text.match(/`+/g) ?? []).map((run: string) => run.length));
      const fence = '`'.repeat(longestRun + 1);
      return `\n\n${fence}\n${text}\n${fence}\n\n`;
    },
  });
  service.addRule('link', {
    filter: 'a',
    replacement: (content, node) => {
      const text = content.replace(/\s+/g, ' ').trim();
      if (text === '') return '';
      const target = linkTarget((node as unknown as { getAttribute(name: string): string | null }).getAttribute('href'), baseUrl);
      // A bracket in the address would end the link early
      return target ? `[${text}](${target.replace(/\(/g, '%28').replace(/\)/g, '%29')})` : content;
    },
  });
  return service.turndown(html).trim();
}
