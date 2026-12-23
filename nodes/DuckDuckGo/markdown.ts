/** Page HTML as Markdown: headings, lists, tables, code and links stay recognisable. */

import TurndownService from 'turndown';

/** The part of the DOM the rules need; this project has no DOM types. */
interface Element {
  nodeName: string;
  className?: string;
  textContent: string | null;
  firstChild: Element | null;
  parentNode: Element | null;
  childNodes: ArrayLike<Element>;
  getAttribute(name: string): string | null;
  querySelector(selector: string): Element | null;
}
const element = (node: unknown) => node as Element;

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

const LINE_ELEMENTS = new Set(['DIV', 'P', 'LI', 'TR']);

/** The text of a code block. Besides line breaks, <br> and an element for each line end a line. */
function codeText(node: Element): string {
  if (node.nodeName === 'BR') return '\n';
  if (node.childNodes.length === 0) return node.textContent ?? '';
  let text = '';
  for (const child of Array.from(node.childNodes)) {
    const isLine = LINE_ELEMENTS.has(child.nodeName);
    if (isLine && text !== '' && !text.endsWith('\n')) text += '\n';
    text += codeText(child);
    if (isLine && !text.endsWith('\n')) text += '\n';
  }
  return text;
}

function codeBlock(pre: Element): string {
  const text = codeText(pre).replace(/^\n|\n$/g, '');
  if (text.trim() === '') return '';
  // The language is in a class of <code>, <pre> or the element around it (GitHub)
  const classes = [pre.querySelector('code'), pre, pre.parentNode].map((node) => node?.className ?? '').join(' ');
  const language = classes.match(/(?:^|\s)(?:language-|lang-|highlight-source-)([\w+#-]+)/)?.[1] ?? '';
  const longestRun = Math.max(2, ...(text.match(/`+/g) ?? []).map((run: string) => run.length));
  const fence = '`'.repeat(longestRun + 1);
  return `\n\n${fence}${language}\n${text}\n${fence}\n\n`;
}

// Marks in the converted text of a table, resolved when the whole table is known. From the private use area.
const ROW = '\ue001';
const HEADER_ROW = '\ue002';
const CELL = '\ue003';
const CELL_TEXT = '\ue004';
const MARKS = /[\ue001-\ue004]/g;

const MAX_COLUMN_SPAN = 30;

/** Rows of cell texts, with the cells that reach over several rows or columns put in every place they cover. */
function readRows(content: string): { cells: string[]; header: boolean }[] {
  const reaching: Array<{ text: string; rows: number } | undefined> = [];
  return content
    .split(/(?=[\ue001\ue002])/)
    .filter((row) => row.startsWith(ROW) || row.startsWith(HEADER_ROW))
    .map((row) => {
      const cells: string[] = [];
      const fromAbove = () => {
        for (let above = reaching[cells.length]; above && above.rows > 0; above = reaching[cells.length]) {
          above.rows--;
          cells.push(above.text);
        }
      };
      for (const cell of row.split(CELL).slice(1)) {
        fromAbove();
        const [spans, text] = cell.split(CELL_TEXT);
        const [columns, rows] = spans.split(',').map(Number);
        const line = text.trim().replace(/\s*\n\s*/g, '<br>').replace(/\|/g, '\\|');
        for (let i = 0; i < columns; i++) {
          // Repeated downwards, where a row could not be understood without it; not sideways
          const value = i === 0 ? line : '';
          reaching[cells.length] = { text: value, rows: rows - 1 };
          cells.push(value);
        }
      }
      fromAbove();
      return { cells, header: row.startsWith(HEADER_ROW) };
    })
    .filter((row) => row.cells.some((cell) => cell !== ''));
}

function table(content: string, node: Element): string {
  const caption = content.slice(0, Math.max(0, content.search(/[\ue001\ue002]/))).trim();
  const before = caption ? `\n\n${caption}` : '';
  const rows = readRows(content);
  const width = Math.max(0, ...rows.map((row) => row.cells.length));

  // One column, or cells with tables and code blocks in them: made for layout, so only what is in the cells counts
  if (width < 2 || node.querySelector('table, pre')) {
    const cells = content.slice(caption ? content.search(/[\ue001\ue002]/) : 0).replace(/\ue003[^\ue004]*\ue004/g, '\n\n').replace(MARKS, '\n\n');
    return `${before}\n\n${cells.replace(/\n{3,}/g, '\n\n').trim()}\n\n`;
  }

  const line = (cells: string[]) => `| ${Array.from({ length: width }, (_, i) => cells[i] ?? '').join(' | ')} |`;
  const header = rows[0].header ? rows.shift()!.cells : [];
  return `${before}\n\n${[line(header), line(Array(width).fill('---')), ...rows.map((row) => line(row.cells))].join('\n')}\n\n`;
}

const isHeaderRow = (row: Element) =>
  row.parentNode?.nodeName === 'THEAD' ||
  Array.from(row.childNodes).every((cell) => cell.nodeName === 'TH' || (cell.nodeName === '#text' && !cell.textContent?.trim()));

const span = (cell: Element, name: string, most: number) => Math.min(most, Math.max(1, parseInt(cell.getAttribute(name) ?? '1', 10) || 1));

/**
 * @param html The part of the page to convert, as text: the converter parses it
 *   itself, because it does not work well on the nodes of another DOM.
 * @param baseUrl Address that relative links are resolved against.
 */
export function htmlToMarkdown(html: string, baseUrl?: string): string {
  const service = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
  // Pictures say nothing in text, and inline ones can be megabytes long
  service.addRule('image', { filter: 'img', replacement: () => '' });
  service.remove(['picture', 'script', 'style', 'noscript', 'template', 'iframe', 'video', 'audio', 'canvas']);
  service.addRule('codeBlock', { filter: 'pre', replacement: (_content, node) => codeBlock(element(node)) });
  service.addRule('link', {
    filter: 'a',
    replacement: (content, node) => {
      const text = content.replace(/\s+/g, ' ').trim();
      if (text === '') return '';
      const target = linkTarget(element(node).getAttribute('href'), baseUrl);
      // A bracket in the address would end the link early
      return target ? `[${text}](${target.replace(/\(/g, '%28').replace(/\)/g, '%29')})` : content;
    },
  });
  service.addRule('cell', {
    filter: ['td', 'th'],
    replacement: (content, node) =>
      `${CELL}${span(element(node), 'colspan', MAX_COLUMN_SPAN)},${span(element(node), 'rowspan', 1000)}${CELL_TEXT}${content}`,
  });
  service.addRule('row', {
    filter: 'tr',
    replacement: (content, node) => (isHeaderRow(element(node)) ? HEADER_ROW : ROW) + content,
  });
  service.addRule('rowGroup', { filter: ['thead', 'tbody', 'tfoot'], replacement: (content) => content });
  service.addRule('table', { filter: 'table', replacement: (content, node) => table(content, element(node)) });

  return service.turndown(html.replace(MARKS, ' ')).replace(MARKS, '').trim();
}
