import { Readable } from 'stream';

jest.mock('axios');
import axios from 'axios';
import * as markdownModule from '../markdown';
import { htmlToMarkdown } from '../markdown';
import { extractFromHtml, fetchPageContent, toPageFormat } from '../pageContent';

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('htmlToMarkdown', () => {
  it.each([
    ['headings and emphasis', '<h2>One</h2><p>a <b>b</b> <i>c</i></p>', '## One\n\na **b** _c_'],
    ['a table without a header row', '<table><tr><td>a</td><td>b</td></tr></table>', '|  |  |\n| --- | --- |\n| a | b |'],
    ['code with its language', '<pre><code class="language-js">if (a &lt; b) {\n\n  x\n}</code></pre>', '```js\nif (a < b) {\n\n  x\n}\n```'],
    ['a bare <pre>', '<pre># not a heading\n  ```</pre>', '````\n# not a heading\n  ```\n````'],
    ['code with <br> and spans', '<div class="highlight-source-sh"><pre><span>a</span><br><span>b</span></pre></div>', '```sh\na\nb\n```'],
    ['code with an element for each line', '<pre><code><div>a</div><div>  b</div></code></pre>', '```\na\n  b\n```'],
    ['code with text after it', '<pre><code>$ cmd</code> output\nmore</pre>', '```\n$ cmd output\nmore\n```'],
    [
      'links and pictures in a cell with a list',
      '<table><tr><td>a</td><td><ul><li><a href="https://e.com/x">x</a></li></ul><img src="data:image/png;base64,AAAA"></td></tr></table>',
      '|  |  |\n| --- | --- |\n| a | -   [x](https://e.com/x) |',
    ],
    ['a title over all columns', '<table><tr><th colspan="2">T</th></tr><tr><th>a</th><td>b</td></tr></table>', '| T |  |\n| --- | --- |\n| a | b |'],
    [
      'lists, links and bars in cells',
      '<table><caption>Plans</caption><tr><th>Plan</th><th>Has</th></tr><tr><td><p>Pro</p></td><td><ul><li>a|b</li><li>c</li></ul></td></tr></table>',
      'Plans\n\n| Plan | Has |\n| --- | --- |\n| Pro | -   a\\|b<br>-   c |',
    ],
    [
      'cells over several rows and columns',
      '<table><thead><tr><th>A</th><th colspan="2">B</th></tr></thead><tbody><tr><td rowspan="2">x</td><td>1</td><td>2</td></tr><tr><td>3</td></tr></tbody></table>',
      '| A | B |  |\n| --- | --- | --- |\n| x | 1 | 2 |\n| x | 3 |',
    ],
    [
      'a layout table around a data table',
      '<table><tr><td><h2>Title</h2></td><td><table><tr><td>a</td><td>b</td></tr></table></td></tr></table>',
      '## Title\n\n|  |  |\n| --- | --- |\n| a | b |',
    ],
    ['a table with one column', '<table><tr><td>one</td></tr><tr><td>two</td></tr></table>', 'one\n\ntwo'],
    ['line numbers beside code', '<table><tr><td><pre>1</pre></td><td><pre>x()</pre></td></tr></table>', '```\n1\n```\n\n```\nx()\n```'],
    ['an absurd span', '<table><tr><td colspan="99999999" rowspan="99999999">a</td></tr></table>', `|${'  |'.repeat(30)}\n|${' --- |'.repeat(30)}\n| a |${'  |'.repeat(29)}`],
    ['text that looks like markup', '<p>1. a_b_c *d*</p>', '1\\. a\\_b\\_c \\*d\\*'],
    ['pictures', '<p>a<img src="data:image/png;base64,AAAA" alt="x"> b</p><p><a href="/big"><img src="x"></a></p>', 'a b'],
  ])('%s', (_name, html, markdown) => {
    expect(htmlToMarkdown(html)).toBe(markdown);
  });

  it.each([
    ['../b?x=1&amp;y=2', '[t](https://example.com/b?x=1&y=2)'],
    ['//other.com/x', '[t](https://other.com/x)'],
    ['/wiki/A_(b)', '[t](https://example.com/wiki/A_%28b%29)'],
    ['#part', 't'],
    ['mailto:a@example.com', 't'],
    ['javascript:alert(1)', 't'],
    ['http://[bad', 't'],
  ])('link to %s', (href, markdown) => {
    expect(htmlToMarkdown(`<a href="${href}">t</a>`, 'https://example.com/dir/page')).toBe(markdown);
  });

  it('keeps the text of a relative link when the page address is unknown', () => {
    expect(htmlToMarkdown('<a href="/x">t</a>')).toBe('t');
  });
});

const SENTENCE = 'A paragraph that is long enough for the page to be taken for an article, with several words in it. ';
const ARTICLE = `<html><head><title>T</title></head><body><nav><a href="/menu">Menu</a></nav><article><h1>T</h1>
  <p>${SENTENCE.repeat(3)}</p><h2>Prices</h2><p>${SENTENCE.repeat(3)}<a href="more">More</a></p>
  <table><thead><tr><th>Plan</th><th>Price</th></tr></thead><tbody><tr><td>Pro</td><td>5</td></tr></tbody></table>
  <pre><code class="language-py">for x in y:\n    z()</code></pre><p>${SENTENCE.repeat(3)}</p></article></body></html>`;

describe('Markdown of a page', () => {
  it('keeps the structure of an article', () => {
    const { content, meta } = extractFromHtml(ARTICLE, 0, { format: 'markdown', url: 'https://example.com/a/' });

    expect(content).toContain('## Prices');
    expect(content).toContain('[More](https://example.com/a/more)');
    expect(content).toContain('| Plan | Price |\n| --- | --- |\n| Pro | 5 |');
    expect(content).toContain('```py\nfor x in y:\n    z()\n```');
    expect(content).not.toContain('Menu');
    expect(meta?.title).toBe('T');
  });

  it('works for a page that is not an article, and honours <base>', () => {
    const html = '<html><head><base href="/docs/"></head><body><h1>Status</h1><ul><li>All good</li></ul><p>See the <a href="x">log</a>.</p></body></html>';
    expect(extractFromHtml(html, 0, { format: 'markdown', url: 'https://example.com/a' }).content).toBe(
      '# Status\n\n-   All good\n\nSee the [log](https://example.com/docs/x).',
    );
  });

  it('does not take a <base> in a comment or a script for the address', () => {
    const html = `<html><head><!-- <base href="https://old.example/"> --><script>x = '<base href="https://old.example/">'</script></head>
      <body><p>See <a href="p">it</a>.</p></body></html>`;
    expect(extractFromHtml(html, 0, { format: 'markdown', url: 'https://example.com/a/' }).content).toBe('See [it](https://example.com/a/p).');
  });

  it('leaves plain text as it was', () => {
    const plain = extractFromHtml(ARTICLE, 0);
    expect(extractFromHtml(ARTICLE, 0, { format: 'text', url: 'https://example.com/' })).toEqual(plain);
    expect(plain.content).not.toMatch(/##|\]\(|```/);
  });

  it('gives pieces that put together are the whole', () => {
    const whole = extractFromHtml(ARTICLE, 0, { format: 'markdown' }).content;
    let start: number | undefined = 0;
    let text = '';
    for (let n = 0; start !== undefined && n < 100; n++) {
      const piece = extractFromHtml(ARTICLE, 90, { format: 'markdown', start });
      text += piece.truncated ? piece.content.slice(0, -1) : piece.content;
      start = piece.nextStart;
    }
    expect(text).toBe(whole);
  });

  it('resolves links against the address after redirects', async () => {
    mockedAxios.get = jest.fn().mockResolvedValue({
      status: 200,
      headers: { 'content-type': 'text/html' },
      data: Readable.from([Buffer.from('<body><p><a href="x">t</a></p></body>')]),
      request: { res: { responseUrl: 'https://final.example.com/dir/' } },
    });
    const { content } = await fetchPageContent('https://example.com/', { format: 'markdown' });
    expect(content).toBe('[t](https://final.example.com/dir/x)');
  });

  it('gives the words when the conversion fails', () => {
    const conversion = jest.spyOn(markdownModule, 'htmlToMarkdown').mockImplementation(() => {
      throw new RangeError('Maximum call stack size exceeded');
    });
    const { content } = extractFromHtml(ARTICLE, 0, { format: 'markdown' });
    expect(conversion).toHaveBeenCalled();
    expect(content).toBe(extractFromHtml(ARTICLE, 0).content);
    conversion.mockRestore();
  });

  it('stays fast and small on code and tables built to be slow or huge', () => {
    const began = Date.now();
    const code = htmlToMarkdown(`<pre>${'<div>abcdefghij</div>'.repeat(20000)}</pre>`);
    expect(code.split('\n')).toHaveLength(20002);
    const wide = `<table><tr>${'<td>a</td>'.repeat(2000)}</tr>${'<tr><td>b</td><td>c</td></tr>'.repeat(1000)}</table>`;
    expect(htmlToMarkdown(wide).length).toBeLessThan(100_000);
    const tall = `<table><tr>${`<td rowspan="1000">${'x'.repeat(500)}</td>`.repeat(50)}</tr>${'<tr><td>b</td></tr>'.repeat(1000)}</table>`;
    expect(htmlToMarkdown(tall).length).toBeLessThan(300_000);
    expect(Date.now() - began).toBeLessThan(8000);
  }, 20000);

  it('refuses a format it does not know', () => {
    expect([undefined, null, '', 'text'].map(toPageFormat)).toEqual(['text', 'text', 'text', 'text']);
    expect(toPageFormat('markdown')).toBe('markdown');
    expect(() => toPageFormat('html')).toThrow('Invalid Output Format "html"');
  });
});
