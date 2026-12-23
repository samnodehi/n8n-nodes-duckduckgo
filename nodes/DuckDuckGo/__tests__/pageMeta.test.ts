import { extractFromHtml } from '../pageContent';
import { readPageMeta } from '../pageMeta';

const ld = (data: unknown) => `<script type="application/ld+json">${typeof data === 'string' ? data : JSON.stringify(data)}</script>`;

describe('readPageMeta', () => {
  it('reads what the head declares', () => {
    expect(
      readPageMeta(`<!DOCTYPE html>
        <html class="x" lang="en-GB"><head>
        <title>Docs &amp; more | Site</title>
        <meta property="og:title" content="Docs &amp; more">
        <meta name="description" content="How  it
          works">
        <meta name="author" content="A. Writer">
        <meta property="article:published_time" content="2025-01-02T03:04:05Z">
        <meta property="article:modified_time" content="2025-02-03">
        <meta property="og:site_name" content="Site">
        </head><body><p>x</p></body></html>`),
    ).toEqual({
      title: 'Docs & more',
      author: 'A. Writer',
      excerpt: 'How it works',
      published: '2025-01-02T03:04:05Z',
      modified: '2025-02-03',
      siteName: 'Site',
      language: 'en-GB',
    });
  });

  it('uses <title>, decoded once', () => {
    expect(readPageMeta('<html><head><title> A &amp; B &amp;lt; \n C </title></head><body></body></html>')).toEqual({ title: 'A & B &lt; C' });
  });

  it('reads dates and author from JSON-LD, also in a graph', () => {
    const page = { '@type': 'WebPage', datePublished: '2025-01-01', dateModified: '2025-03-01' };
    const article = { '@type': 'Article', datePublished: '2025-01-01', author: [{ name: 'A. Writer' }] };
    const expected = { published: '2025-01-01', modified: '2025-03-01', author: 'A. Writer' };
    expect(readPageMeta(`<html><head></head><body>${ld({ '@graph': [page, article] })}</body></html>`)).toEqual(expected);
    expect(readPageMeta(`<html><head>${ld('{broken')}${ld([page, article])}</head><body></body></html>`)).toEqual(expected);
  });

  it('does not give the date of one item of a list to the page', () => {
    const items = [{ datePublished: '2025-01-01', author: 'One' }, { datePublished: '2025-01-02', author: 'Two' }];
    expect(readPageMeta(`<html><head>${ld(items)}</head></html>`)).toEqual({});
    expect(readPageMeta(`<html><head>${ld({ '@type': 'ItemList', itemListElement: items })}</head></html>`)).toEqual({});
  });

  it('leaves out an author that is only an address', () => {
    expect(readPageMeta('<head><meta property="article:author" content="https://facebook.com/someone"></head>')).toEqual({});
  });

  it('takes the name from another place when one gives an address', () => {
    const profile = '<meta property="article:author" content="https://facebook.com/someone">';
    expect(readPageMeta(`<head>${profile}${ld({ author: [{ name: 'Jane' }, { name: 'Joe' }] })}</head>`)).toEqual({ author: 'Jane, Joe' });
  });

  it('reads a page that leaves out <head> and <body>', () => {
    expect(readPageMeta('<!doctype html><meta charset="utf-8"><title>T</title><meta name="author" content="A"><p>x</p><svg><title>Icon</title></svg>')).toEqual({
      title: 'T',
      author: 'A',
    });
  });

  it('is not misled by tags inside scripts, comments and titles', () => {
    expect(
      readPageMeta(`<html><head><script>var a = "<body></head>"</script><!--[if IE]><body><![endif]--><title>The <body> tag</title>
        <meta property="og:site_name" content="S"></head><body><meta name="author" content="A comment"></body></html>`),
    ).toEqual({ title: 'The <body> tag', siteName: 'S' });
  });

  it('is not misled by tags inside attributes', () => {
    const description = '<meta name="description" content="The <body> element, unlike </head> or a <div>">';
    expect(readPageMeta(`<head>${description}<title>T</title><meta name="author" content="A"></head><body><p>x</p></body>`)).toEqual({
      title: 'T',
      author: 'A',
      excerpt: 'The <body> element, unlike </head> or a <div>',
    });
  });

  it.each(['<meta content="', '<a b=" ', '<script ', '<script type="application/ld+json">', '<!--', '<title>', '<base ', '<html '])('stays fast on a row of %s', (tag) => {
    const began = Date.now();
    readPageMeta(tag.repeat(40000));
    expect(Date.now() - began).toBeLessThan(3000);
  });

  it.each(['', '<p>no head</p>', '<html><head><meta><meta name=""></head>', ld(null), ld('[1, "x", null]')])('finds nothing in %j', (html) => {
    expect(readPageMeta(html)).toEqual({});
  });
});

describe('metadata of a page', () => {
  it('is given for a page that is not an article', () => {
    const { content, meta } = extractFromHtml('<html lang="de"><head><title>Status</title></head><body><p>All good</p></body></html>', 0);
    expect(content).toBe('All good');
    expect(meta).toEqual({ title: 'Status', language: 'de' });
  });

  it('keeps what Readability finds for an article and adds what it does not give', () => {
    const text = 'A paragraph that is long enough for the page to be taken for an article, with several words in it. '.repeat(4);
    const html = `<html lang="en"><head><title>T</title><meta property="article:modified_time" content="2025-02-03"></head>
      <body><article><h1>T</h1><p class="byline">By A. Writer</p><p>${text}</p><p>${text}</p></article></body></html>`;
    expect(extractFromHtml(html, 0).meta).toMatchObject({ title: 'T', author: 'By A. Writer', modified: '2025-02-03', language: 'en' });
  });
});
