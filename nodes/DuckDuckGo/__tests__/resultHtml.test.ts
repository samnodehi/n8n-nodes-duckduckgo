import { cleanText, normaliseDdgUrl, parseWebResults } from '../resultHtml';

describe('cleanText', () => {
  it.each([
    ['How to use the &lt;div&gt; tag in <b>HTML</b>', 'How to use the <div> tag in HTML'],
    ['if a &lt; b and c &gt; d', 'if a < b and c > d'],
    ['impl <b>Future</b>&lt;Output = T&gt;', 'impl Future<Output = T>'],
    ['Caf&eacute; &#8217;x&#x2F;y&#x27; &amp;&nbsp;more', 'Café ’x/y\' & more'],
    // Decoded once: a page about entities shows them
    ['write &amp;lt; for a bracket', 'write &lt; for a bracket'],
    ['  two\n lines ', 'two lines'],
    ['', ''],
  ])('%j', (html, text) => {
    expect(cleanText(html)).toBe(text);
  });
});

describe('normaliseDdgUrl', () => {
  it('unescapes the attribute value once', () => {
    expect(normaliseDdgUrl('https://a.com/?a=1&amp;b=2')).toBe('https://a.com/?a=1&b=2');
    // `&copy=` in an address is a parameter, not a copyright sign
    expect(normaliseDdgUrl('https://a.com/?a=1&copy=2')).toBe('https://a.com/?a=1&copy=2');
  });

  it('unwraps a redirect with an escaped second parameter', () => {
    expect(normaliseDdgUrl('//duckduckgo.com/l/?uddg=https%3A%2F%2Fa.com%2F%3Fx%3D1%26y%3D2&amp;rut=0')).toBe('https://a.com/?x=1&y=2');
  });
});

describe('parseWebResults', () => {
  it('counts the blocks it drops, so an all-ads page is not a parse failure', () => {
    const ad = '<div class="result results_links web-result"><h2 class="result__title"><a class="result__a" href="https://duckduckgo.com/y.js?ad_domain=x">Ad</a></h2></div>';
    expect(parseWebResults(ad)).toEqual({ results: [], containers: 1 });
    expect(parseWebResults('<html></html>')).toEqual({ results: [], containers: 0 });
  });
});
