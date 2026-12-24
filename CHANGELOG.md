# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **Compatibility note:** Earlier changelog entries described reliability modules and UI options (adaptive backoff, circuit breaker, retry logic, reliability settings) that were later found not to affect runtime search execution. In 32.5.0, those inert options are removed and the documentation now reflects actual runtime behavior.

---

## [Unreleased]

### Security

- **The bundled `linkedom`, which reads the pages, is now 0.18.15, with `css-what` 8.1.0 and `domutils` 4.1.2 under it.** The versions before had published advisories, most of them about deeply nested documents and selectors that crash the parser or take very long. The node reads each page in a separate thread and stops it at a time limit, so the effect on a workflow was small. The text and Markdown of 23 real pages are the same as with 32.22.3.

### Changed

- Tests load the packages under `linkedom` that ship only as ES modules through a small transform (`scripts/jest-esm-transform.js`). Users do not meet these modules: the package holds a bundle that also runs on Node.js 18.

---

## [32.22.3] - 2026-12-24

### Changed

- **All libraries are now part of the package, and npm installs no library beside it.** 32.22.2 did this for `linkedom` only. axios, `html-entities`, `turndown` and Readability, and the libraries under them, were still installed by npm, which picks their versions again at every update, so a new version of one could have made updates inside a running n8n fail as 32.22.1 did. It has not happened. It was reproduced by giving axios a newer `https-proxy-agent`: the update from 32.22.2 then fails with a file that is no longer there.
- The versions are the ones npm installs today: axios 1.23.0 (with `follow-redirects` 1.16.3 and `form-data` 4.0.7), `html-entities` 2.6.1, `turndown` 7.2.5, Readability 0.6.0 and `linkedom` 0.18.12. `npm audit` in your installation no longer lists them; a fix in one of them comes with a release of this node.

---

## [32.22.2] - 2026-12-24

### Fixed

- **Updating the node inside a running n8n failed with "The specified package could not be loaded".** Reproduced for updates to 32.22.1 from 32.12.2, 32.15.3, 32.19.2, 32.20.0, 32.21.0 and 32.22.0. n8n replaces the package while it runs, and Node.js keeps every `package.json` it has read until the process ends. 32.22.1 went back to `linkedom` 0.18.12, whose own libraries sit in other folders than those of 0.18.13 and later, so Node.js looked for a file that was no longer there. A fresh install was not affected. `linkedom` 0.18.12 and the libraries under it are now one file inside the package (`dist/vendor/linkedom.js`, licences in `dist/THIRD_PARTY_LICENSES.txt`), so their place cannot change between versions. An update from any of these releases works without a restart, also after a failed update to 32.22.1. Going back to 32.22.1 or earlier may still need a restart of n8n.

### Changed

- `linkedom` is no longer a dependency that npm installs, so `npm audit` in your installation does not list it. The bundled version is the one 32.22.1 pinned, with the advisories named in that entry.
- CI and the release workflow update the package from older releases, among them 32.22.1 and the newest one on npm, inside one Node.js process, with n8n's own install steps, and read a page afterwards (`scripts/check-in-place-update.mjs`). A release that fails this is not published.

### Documentation

- The README names the oldest n8n version: 1.93.0 to install from the interface, 1.85 to 1.92 with a command by hand, and none before that. Measured by installing and running 32.22.1 in a selection of n8n's Docker images between 1.80.0 and 3.7.4.

---

## [32.22.1] - 2026-12-23

### Fixed

- **A fresh install could not be loaded on Node.js before 20.19, or from 21.0 to 22.11** (`ERR_REQUIRE_ESM`, reproduced on 18.0, 18.20, 20.18 and 22.11). The package asked for `linkedom ^0.18.0`, and npm chose 0.18.13 or later, which needs an ESM-only package that those versions cannot load. Our lockfile held 0.18.12, so every test passed. `linkedom` is now pinned to exactly 0.18.12. The 32.20.0 entry said that it stays on 0.18.12; for users that was not so. `npm audit` lists advisories against the libraries under `linkedom`, with this version (5 entries) as with 0.18.15 (3). They concern slow or failing work on hostile documents and selectors; the selectors are fixed in our code, and pages are read in a worker with a time limit of 10 seconds.

### Changed

- CI installs the packed archive in an empty folder on Node 18, without our lockfile, then loads the node and reads a page with it (`scripts/smoke-installed-package.mjs`).

---

## [32.22.0] - 2026-12-23

### Added

- **Web Search: a custom date range.** Time Period has a new choice, Custom Range, with From Date and To Date (`timeFilter: "custom"`, `dateFrom`, `dateTo`). An empty To Date is today. A date that does not exist, or a From Date after the To Date, is an error and not a search without the limit. News, Image and Video Search keep their fixed periods.
- **Page text as Markdown.** Output Format (`pageContentFormat`: `text` or `markdown`, default `text`) in Extract Page Content and beside Fetch Page Content in Web and News Search. Markdown keeps headings, lists, tables, code blocks and links with full addresses, so a model can read a price table or follow a link; pictures are left out. New dependency: `turndown` (MIT, no native code).
- **Page metadata for every page, not only for articles.** With Include Page Metadata, documentation, product and listing pages now also give their title, author, dates, excerpt and site name, read from the page's head and its JSON-LD. Two fields are new: the date of the last change (`modified`, `pageModified`) and the language (`language`, `pageLanguage`). Values that were already found for articles are the same as before.
- **Instant Answer: facts from the infobox** (`infobox`, a list of `label` and `value`), the kind of thing the answer is about (`entity`) and its own site (`officialWebsite`), each only when DuckDuckGo sends it. No extra request.
- **18 more regions**, among them Turkey, Ukraine, China, Indonesia, Chile, Colombia, Peru, South Africa, the Philippines and Thailand. The Region list now holds every region of the menu on DuckDuckGo's HTML results page. Nothing was removed or renamed.

### Fixed

- **Web Search: the OR Terms operator failed on every use.** The editor stores comma-separated text and the code expected a list, so the search ended with `operators.or.filter is not a function` before any request, since the first release. The terms are also sent without brackets now: in a live test DuckDuckGo followed `fastify OR koa` and ignored `(fastify OR koa)`.
- **Text in angle brackets was missing from result titles and descriptions.** `impl Future<Output = T>` came back as `impl Future`, and "the `<div>` tag" as "the tag": the escaped text was decoded first and then removed as if it were markup. It now stays, in Web Search and in the News/Video fallback.
- **News and Video fallback results had no description.** The fallback read each result only up to its title. It now reads the page as Web Search does, and the check that drops unrelated fallback news now looks at the description too, without counting words such as "the" or "what" as a match.
- **News and Video texts could contain `<b>` tags**, DuckDuckGo's marks around the words of the query. They are removed.
- **A result address with several parameters could contain `&amp;`** instead of `&`.
- **Pages that are not in UTF-8 came back with `�` in place of their letters, without an error.** The encoding is now read from the byte order mark, the `Content-Type` header or the declaration in the document. This covers the encodings browsers know, such as Windows-1251, Shift_JIS, EUC-KR and GBK. UTF-8 pages that a server labels `iso-8859-1` or `windows-1252`, as many do without looking at the file, are still read as UTF-8.
- **Text files were damaged or refused.** `text/plain` was treated as HTML, so `<...>` parts and line breaks were lost, and Markdown, CSV, JSON, YAML and XML gave `Unsupported content type`. They are now returned as they are, by Extract Page Content and by Fetch Page Content. A PDF is still refused.
- **Search operators given as one text** (`"searchOperators": "site:arxiv.org filetype:pdf"`, as the README showed) sent a meaningless query. Such text is now added to the query as it is, and the README shows the fields the editor stores. Numbers and lists from an expression work too.
- **Language Code refused most languages**, for example `fa`, `uk` and `cs`. Any two-letter code is accepted now.
- **The descriptions of the search operators say which ones DuckDuckGo does not document** (OR Terms, In Body, Related, Cache, Define, All In Title, All In URL, All In Text, Location, Language Code). They stay available. Exclude Words shows how to leave out a whole site (`site:example.com`).
- **README: how to use the node as an AI Agent tool.** The steps did not say that the query must be left to the model, and without that the tool has no input. A line about an environment variable that the n8n versions this node runs on no longer read was removed.

---

## [32.21.0] - 2026-12-22

### Added

- **Video Search: Time Period and Duration filters.** `timeFilter` (past day, week or month) and `durationFilter` (short: mostly under 4 minutes; medium: 4 to 20; long: over 20), sent in the `f` parameter of the `v.js` request; without a filter the request is what it was. A live test on 2026-12-22 with one query found every result inside the chosen period, and inside the length for medium and long (short: 44 of 51 under 4 minutes, 7 between 4 and 20); the two filters combine. A filtered search that fails does not use the HTML fallback, which cannot filter; an empty filtered result carries `filtersRequested` and a warning. A value outside the lists is an error before any request. **Not offered:** definition (`high` gave almost the unfiltered list, `standard` exactly it) and license (both values returned one identical list). **What you might notice:** nothing until a filter is chosen.

- **Extract Page Content can read a long page in pieces.** A new option, Start Character (`pageContentStart`, default 0), begins the text at that character. When `pageContentMaxLength` leaves text out, the output now also carries `pageContentNextStart` (where to continue) and `pageContentLength` (the length of the extracted text), so an AI Agent or a loop can go on from there. Each piece downloads the page again. Also: a cut no longer falls between the two halves of an emoji or another character stored as a pair. The search operations' Fetch Page Content is unchanged apart from that last point. **What you might notice:** two extra fields on a cut Extract Page Content output (a page over 2 MB whose text fits the limit gets only `pageContentLength`, counted over the part that was read); nothing else unless the option is set.

### Changed

- **README: what n8n 3 needs before this node can be installed or updated.** n8n 3.0 changes the default of `N8N_UNVERIFIED_PACKAGES_ENABLED` to `false`, and this node is not verified by n8n. The new section says to set it to `true`, what n8n's documentation says happens without it, and what a test with n8n 3.0.0, 3.4.1 and 3.7.4 showed. No code change.
- **CI also builds and tests on Node 26**, the Node version of the n8n 3.7.4 image, in the same required job as Node 22.

### Fixed

- **Web Search returned only the first page, about ten results, whatever Maximum Results said.** Above 10 it now follows the "Next" form of the result page, as News and Video already follow their next page: at most five pages, a pause of one to two seconds before each further one, repeated addresses dropped, and a warning on the canvas when a later page fails or the page limit ends the search. With ranking rules, pages are fetched until enough results survive them. A live test on 2026-12-22 asked for 25 results for the past week and got 25 different ones in two requests; pages have held 10–15 results, so 100 is not expected to be reached. Web Search entries in the cache are now separate for searches with and without ranking rules. **What you might notice:** a workflow with Maximum Results above 10 gets more results, takes a few seconds longer and sends up to four more requests per item, which counts towards DuckDuckGo's rate limit; 10 or less is one request as before.

- **The 32.20.0 notes named the wrong axios version.** They said 1.21.1; the released `package.json` asks for `^1.22.0`. The proxy behaviour described for 32.20.0 was checked again on 1.22.0 and is the same.

---

## [32.20.0] - 2026-12-06

### Added

- **Image Search: filters for Time Period, Size, Color, Image Type, Layout and License.** Six options in Image Search Options (stored as `timeFilter`, `sizeFilter`, `colorFilter`, `typeFilter`, `layoutFilter`, `licenseFilter`; each defaults to any) ask DuckDuckGo to limit the images. They go into the `f` parameter of the `i.js` request, which has six fixed positions (time, size, color, type, layout, license); without a filter the request is exactly what it was. **Why this is back:** the same filters were removed in 32.5.0 because a smoke test suggested they were silently ignored, and DuckDuckGo does answer an unknown value with the unfiltered list and no error. A live check on 2026-12-06 (one test query, one request per value, with one unfiltered list taken at the start for comparison; the raw numbers are not part of the package) showed that every value in the lists gives a result list different from the unfiltered one, and that layout, size (Small, Wallpaper), `gif` and `transparent` move the images the way their name says (shape, width, share of gif and png files); two filters together give images that fit both (Wallpaper and Wide: every image at least 1280 pixels wide, 97% of them wide). What was not checked: that an image has the color, or that the license label is right (only that the list changes), and how strongly `Large` and `photo` filter: `Large` changed 22%, 16% and 4% of the images for three test queries, because the unfiltered list is already mostly large images, and `photo` changed 11% for one query and 78% for another. A second unfiltered list taken six hours after the first was identical, so these differences are not drift. The values are therefore in closed lists, and a value outside them (from an expression or a tool input) is an error before any request, because a wrong value cannot be seen in the answer. The filters are part of the cache key. When filters leave no image, the output item carries `filtersRequested` and a hint says so (with all six set the test query returned nothing); `filtersRequested` is also in the raw result. Old `size`, `color`, `type`, `layout` and `timePeriod` in saved workflows are still ignored, so no saved workflow starts to filter. **What you might notice:** nothing, until a filter is chosen; then fewer results than `Maximum Results`, or none. **Not added:** hiding AI-generated images; the one parameter tried (`kbj=1`, the DuckDuckGo app's setting) changed almost nothing for one query (92 of 93 images the same), so there is no evidence that this endpoint honours it.

### Fixed

- **A wrong value in one item no longer fails every item when several items are searched.** The code that turns a failed item into an error item asked n8n for the input data of an item number instead of reading the item, so it threw for every item after the first, and the whole run failed instead of one item. It is in released versions: any error in an item after the first reached it (for example the Web Search Time Period validation of 32.19.0 with a value that differs per item), and the Image Search filters make it easier to reach, because an expression such as `{{ $json.size }}` can give item 2 a wrong value. The failed item is now an error item with its input data, as it was meant to be, and the other items keep their results. **What you might notice:** in an error item, the fields `success`, `error` and `operation` now always describe the failure; before, a field of the same name in the input item (the output of an earlier DuckDuckGo node has `success: true`) overwrote them and the failure looked like a success.

### Changed

- **Dependencies: axios 1.22.0 or later, and linkedom stays on 0.18.12** (corrected after release). axios since 1.21.1 raises its `follow-redirects` floor to fix a published CVE; proxy behaviour on 1.22.0 was compared with 1.20.0 and is the same (HTTPS_PROXY, https_proxy and ALL_PROXY route, NO_PROXY exempts, HTTP_PROXY alone does not apply to https). linkedom 0.18.13 and later need css-select 7, which is ESM-only and requires Node 20.19 or later; with it the test runner cannot load the page extraction code and the package would stop loading on Node 18 and early Node 20 (the package says Node 18 or later). Dependabot is told to skip those versions until the Node floor is raised on purpose.

- **README: a section on using a proxy, and the privacy line no longer says that no proxy can be involved.** The node still has no proxy option (the old one never worked and stays removed). Its search requests go through axios, which follows `HTTPS_PROXY`, `https_proxy`, `ALL_PROXY` and `NO_PROXY` of the n8n process; this was checked locally against a loopback HTTP proxy, and the new section says what was and was not tried (no SOCKS). No code change.

- **README: the table of examples links the published templates correctly.** Example 11 is now in n8n's template library ([n8n.io/workflows/22421](https://n8n.io/workflows/22421), approved 2026-11-10) and example 9 is linked too ([n8n.io/workflows/21675](https://n8n.io/workflows/21675)). Example 5 no longer claims a published template: n8n.io/workflows/20413 was taken off the library on 2026-10-20 and answers 404; example 11 is the fuller version of it.

---

## [32.19.2] - 2026-11-04

> The code of the node is unchanged from 32.19.1; this release carries the README with the two new examples, which is the page npm shows.

### Added

- **Example 10: find the earliest reports of a news story.** `docs/examples/10-news-trace.json` takes a headline or an article link, runs a News Search and a Web Search (both with Fetch Page Content and page metadata), and shows one HTML file that groups the pages that carry the same text and names the page with the earliest trustworthy date in each group. It has no model and needs no credential. The comparison is plain code in a Code node: runs of five words per paragraph, quotations and text that a site repeats left out, a page joins a group only when it matches more than half of it; a group is given an earliest page only when the dates settle the order, otherwise the reason is shown. A group means shared wording, not authorship. Needs this node 32.19.1 or later (Web Search Time Period of 32.19.0; the page-fetch guard of 32.19.1, because the form can fetch a link that a person types) and n8n 2.18 or later for the links in the preview.
- **Example 11: a cited research report that searches again for what is missing.** `docs/examples/11-gap-filling-report.json` is the research report of example 5 with a second round and stricter checks: a sub-question without a single kept finding gets a rewritten query (the model sees the question, the failed query and the earlier queries, never page text; code removes quotation marks, drops repeated queries and queries with operators or addresses, keeps two at most, and skips the round after a block) and one more Web Search. Source ids only ever grow, so a finding of the first round still points at the page it quoted; one site gives at most two sources. A finding is kept only when its quote is at least eight words, has no ellipsis inside, is in the source text, and holds every number of the claim. The form ends in one HTML file with a preview and a **Download** button, as in examples 9 and 10. Needs this node 32.19.1 or later and n8n 2.18 or later for the links in the preview.

---

## [32.19.1] - 2026-10-31

### Security

- **Page fetching: names that only resolve inside a network, a trailing dot, more reserved ranges, and the resolved address.** `Extract Page Content` and `Fetch Page Content` (and the page text of the search operations) refuse addresses that are not public, because the URL can come from a search result that an AI Agent follows. The guard compared only literal addresses and a short list of names, so these URLs were **not** refused: `http://localhost./` and `http://foo.localhost./` (a trailing dot), single-label names such as `http://n8n:5678/` and `http://redis/` (Docker and local-network service names), `http://printer.local/`, `http://metadata.google.internal/` and other names ending in `.internal`, `.lan`, `.localdomain`, `.home.arpa`, `.svc`, `.cluster.local`, and addresses in reserved ranges (198.18.0.0/15, 192.0.0.0/24 and the documentation ranges, multicast, 240.0.0.0/4 and the broadcast address, and for IPv6 multicast, Teredo, 6to4 that carries a private address, the documentation range and local-use NAT64). All of these are refused now. In addition, a name that looks public is checked when the socket connects: if it resolves to a private, loopback, link-local or reserved address (any one of the answers), the connection is refused, for the first request and for every redirect hop. This closes the DNS rebinding gap that the earlier entries listed as out of scope. **What you might notice:** a page on a single-label or internal name that you fetched on purpose (for example `http://wiki/` inside your own network) is now refused with `Refused to fetch a private, loopback or link-local address`. There is no option to allow it. When a proxy is configured in the environment (`HTTP_PROXY`, `HTTPS_PROXY` or `ALL_PROXY`, whatever `NO_PROXY` says) the proxy resolves the target itself, so the check of the resolved address is not made; the name and literal-address checks and the check of every redirect target still are, and a fetch through a proxy on a private address keeps working. A refusal at connect time reads `Refused to connect to a private, loopback or link-local address`. **Hosts whose DNS answers private addresses for public names** (VPN or proxy tools in fake-IP mode, DNS sinkholes, some tailnet setups) will have every fetch refused; there is no option to allow it. A redirect behind a proxy is now judged by the address it points to, not by the proxy.

### Changed

- **Example 9: the research agent chooses the Time Period of each web search.** In 32.19.0 the example fixed the period of the web search tool from the plan (past day or week only), which left the agent no way to drop the limit when it found nothing. The tool now takes the period from the agent (`d`, `w`, `m`, `y` or empty, as an AI-filled parameter), the agent gets the plan's period as a suggestion and is told to search again without it when a limited search finds nothing, and the failure message names the period of the last limited search. Files in `docs/examples/` are not part of the npm package, so there is no new release: import the file again to get it.

---

## [32.19.0] - 2026-10-25

### Added

- **Web Search: a Time Period option.** `Time Period` (stored as `timeFilter`) asks DuckDuckGo to limit the results to the past day, week, month or year; All Time, the default, sends no limit, so a Web Search without the option is exactly what it was. Before, only News Search could be limited. It is sent as `df` in the request body of the HTML endpoint; a live check on 2026-10-25 showed different result lists for no limit, past day and past week. The period is part of the cache key. Any other value, from an expression or a tool input, is an error instead of an unfiltered search. The old `timePeriod` of Web Search (removed in 32.5.0 because it was never sent) stays ignored if it is still stored in a workflow, so no saved workflow starts to filter. **What you might notice:** pages without a date can be left out of a limited search, so the list may be shorter or empty. The example workflow 9 uses it: its research step searches the past day or week when the plan asks for the latest pages, and knows today's date. **For example 9 this means** that a topic such as "the last week" can end with no dossier when too few dated pages are found (the result page then names the limit as the reason); a topic without a recent period is not limited. Example 9 needs this version: an older node ignores the option and searches without a limit.

---

## [32.18.1] - 2026-10-25

### Fixed

- **Page text: the text of neighbouring elements is no longer glued together.** For pages that Readability recognises as an article, the node took the text of the article as one string, which joined elements with no whitespace between them ("Model update5 days agoSecond item"). A sentence could then start in the middle of a word, which broke every comparison of whole words against the text, such as the quote check of example 9 (a live run on a news-card page verified quotes from one site only and ended with no dossier). The article is now turned into text the way the other two extractors do it: the end of a paragraph, heading, list, list item, table, table cell or row, or similar block, and `<br>`, are line breaks; formatting tags such as `<b>`, `<em>` or `<sup>` are removed without a space, so a word is not split; every other tag is a space, which is dropped in front of closing punctuation; entities are decoded. **What you might notice:** `content` of such pages has line breaks between blocks and a space where an element ended; the words themselves are the same, but a cut at `pageContentMaxLength` can land slightly earlier in the text because of the added separators.

---

## [32.18.0] - 2026-10-24

### Changed

- **News Search: a workflow saved without Time Period now searches the past week, the default of the option.** The option has Past Week as its default, but it is stored only after it has been added; without it the code used all time, so a News Search without the option returned articles of any age, whatever the editor would have shown after adding it. The code default is now the same (`w`). **What you might notice:** a News Search that has no Time Period set returns articles of the past week only, so fewer or different results than before, and the notice that fewer results came back than were asked for (`Asked for N and returned M`) can appear more often. AI agents that use the node as a tool and do not pass the option are affected too. To keep the old behaviour, add the option Time Period and choose All Time (stored as the empty value, which is still all time). Examples 3, 4 and 9 set the period themselves and do not change.

---

## [32.17.3] - 2026-10-23

### Fixed

- **News and Video search provoked DuckDuckGo's bot-detection page themselves.** The two requests of `newsVideoSearch.ts` (the page that carries the token, and `news.js` / `v.js`) sent no `Accept-Encoding`, so axios sent its own default, `gzip, compress, deflate, br`, which DuckDuckGo answered with the challenge page (HTTP 202) in 6 of 9 requests from the one connection that was tried; the web, image and fallback requests already sent `gzip, deflate, br`, and with that value (or `gzip, deflate`, or `identity`) none of 15 requests was challenged. A challenge starts the node's one-minute pause, so the Image search that followed was refused too, and the symptom looked like a blocked server address. The two requests now send `Accept-Encoding: gzip, deflate, br`, and a test pins it. A block on the address of a server can still happen (see Bot-detection challenge in the README); it is no longer the only explanation for News and Video being refused.

### Added

- **An eighth example workflow: find broken links on a web page.** `docs/examples/08-broken-links.json` takes a page address from a form (kept behind n8n login), collects the links to other pages in its source and asks each one without following redirects, so a redirect that loses the page is seen; a redirect that only changes the scheme, `www.` or a closing slash is asked once more, because the link's real answer is behind it. For broken links and for redirects that lose the page it takes the old title from the Wayback Machine's newest saved copy, compares a redirect with it, and uses one Web Search per gone page for the exact title to look for a page that still has it. The result is a table with what is wrong, a link to the saved copy when the Wayback Machine has one, and a replacement: verified when its own title contains the old title, marked Possible when a page on the same site has nearly the same words. Only the first 12 problems get this closer look, and a replacement is found for only some of the broken links. The page itself is read without following redirects blindly: one redirect is followed, to a public address only. Links made by JavaScript are not seen, and links to social networks are left out. It needs no credential at all, and runs only on self-hosted n8n, like every workflow that uses this node. Keep its form behind n8n login: it downloads the pages a page links to, and it cannot tell a public name from one that points to a private address.
- **A ninth example workflow: a topic dossier as one HTML file.** `docs/examples/09-topic-dossier.json` takes a topic from a form and shows one HTML file on the form page, in a sandboxed preview with a Download button (the same page gives the reason when there is no dossier; a click always starts a download; the form's own file ending downloads on page load with no click, which a browser may not allow while the page still says "downloaded"; tested in Chrome and Firefox, Safari was not; the links in the preview need n8n 2.18 or later, where the form page's sandbox lets a link open in a normal tab, and the downloaded file does not), and uses every operation of the node (the Video and Image searches when pictures and videos are asked for). An AI agent with Web Search and Extract Page Content as tools reads pages, and code keeps a finding only if its quote is in the text, or the search snippet, of a page the tools returned. The comparison is on whole words, without case, zero-width joiners and combining marks; a sign, a currency, a decimal point or a missing word is not forgiven, and a quote is refused when a word like "not" or "only" stands right next to it on the page (the word list covers English, Spanish, French, German, Italian, Portuguese, Russian and Turkish; for other languages that guard does not apply, and digits are compared as they are written). Only the top-level fields of what a tool returns are read, and the quotes must come from at least two sites. News (for the period that the plan names: the past day, week or month, or any time), Instant Answer and Search Suggestions are one search each (Video and Image too, when asked for), with waits between searches. A second model writes the overview from the verified findings, and a paragraph that cites no existing source is dropped. A design agent that never sees web text writes a style sheet, which a checker tool and the code accept only as plain CSS from a list of properties with opaque, readable colours, with one of six palettes as the fallback. Code builds the HTML: every text escaped, no script, a print rule (dark text on white paper, so Print > Save as PDF is readable; the result page says how), and a content policy right after the character-set tag that allows only the picture hosts used. Pictures and videos are left out unless asked for: they are then links, or links with thumbnails that a vision model approves one by one (safe); if that check fails, none is shown. If DuckDuckGo refuses the news, video and image searches, those sections are left out and the page says so (a longer wait was tried and does not help while a block lasts); the note that thumbnails could not be checked is only given when there was a thumbnail to check. The quotes are checked against the pages; the claims are not fact-checked, and the file says so. It needs an OpenRouter credential (`deepseek/deepseek-v4.1-flash-1017`, with the `inference-net/fp8` provider preferred) and runs only on self-hosted n8n. A run takes one to two minutes and typically 5 to 7 searches. Keep its form behind n8n login: an agent reads the pages that searches find.

---

## [32.17.2] - 2026-10-19

### Added

- **Example 5 shows the passages behind a citation.** The report cited sources but not the words that backed them, so a reader could not see what a citation rested on or check it later. Each cited source in "Sources" now lists up to four of the passages that were verified in it (one line each, cut at 300 characters, with "+N more verified" when there are more), under a note that they were found in the source text (the page, or the search snippet when the page could not be read) as read on the day of the run, that capitals, quote marks, dashes and ellipses may differ, that they are not matched to single sentences, and that the page may have changed since. The prompts and the verification are unchanged, and the page now wraps long unbroken text. The repo file changes; the published template (n8n.io/workflows/20413) and copies already imported into n8n keep the old behaviour until they are replaced.

### Fixed

- **Example 1 put a page's title, site name, extract and address into its Markdown brief as they were.** The note on the brief says it can go to Slack or an email, and wherever it is rendered as HTML a title such as `<img src=x onerror=...>` became a live element, `[x](http://...)` in an extract became a link, an address containing `)` could end its own link, and a site name starting with `#` or `-` became a heading or a list item. Page text is now one line, `<` and `>` are entities, `[`, `]`, backticks and `\` are escaped, a line that starts with Markdown syntax is escaped (a title ending in `#` keeps it), invisible Unicode tag characters (which can carry hidden text) are removed, and an address becomes a link only if it is http(s), with parentheses, quote marks, angle and square brackets, backslashes, backticks, control characters and whitespace encoded. For ordinary pages the brief is unchanged; the differences are small: an empty title shows the site name instead of "Untitled", titles are cut at 200 characters and site names at 100, a missing or non-http(s) address gets no "Read in full" line (it used to print `(undefined)` or an `ftp:` link), an empty site name no longer leaves a leading " · " before the date, the question line is escaped and cut at 300 characters, and a cut never splits a surrogate pair. Nothing in the workflow renders the brief, so the risk was in what the user did with it; a consumer that does not read Markdown (a plain-text email, Slack) shows the backslashes and entities as they are. `exampleBrief.test.ts` runs the node's code against such text. Example 1 is not published in n8n's template library, so only the repo file changes.
- **Example 5 could show text from a page as live HTML, or as a link the page chose.** The report's Markdown escaped `<` with a backslash and the converter still emitted the tag, so a page whose title or host contained `<img src=x onerror=...>` produced a live element; and a page address containing `)` could end its own link and add another, because parentheses were not encoded. `<`, `>` and `&` are now written as entities, an address encodes parentheses, quote marks, angle and square brackets, backslashes, backticks and whitespace, and titles, hosts, dates, the question and the sub-questions of the coverage table are reduced to one line (zero-width characters, direction overrides and Unicode tag characters removed, the joiners and direction marks some scripts need kept; titles cut at 200 characters, hosts at 100, dates at 40) so that a line break cannot start a list item or a heading. `exampleReport.test.ts` runs the node's code against such text. Whether n8n's form page removes live tags depends on the n8n version; the example no longer relies on it. The repo file changes; the published template (n8n.io/workflows/20413) and copies already imported into n8n keep the old behaviour until they are replaced.
- **Example 6 could accept a copyright year, or a sentence about another measure.** It kept a later figure when the sentence held the new value and a later year within 80 characters, so footer text such as "© 2025 Example Corp. ... 45% ...", or a sentence that merely had a number, could pass if the model proposed it. A year written right after `©`, `(c)` or `copyright` no longer counts, and a quote that contains `©` or "all rights reserved" is refused. A sentence with no word that begins like a word of the article's measure (a plural finds its singular) is still shown, with a note in the table ("The sentence does not name the same measure as the article ..."), because code cannot know that two sentences measure the same thing but can see when they share nothing. When the model returns several later figures for one measure, the one with fewer warnings (a different unit, a measure not named) is kept, and among equals the latest year; before, the latest year always won. The prompt now also tells the model that the year must be the one the value refers to. A date such as "Updated March 2025" is not recognised by code: it could belong to a real sentence. The repo file changes; the published template and copies already imported into n8n keep the old behaviour until they are replaced.
- **Web and Image Search did not report an HTTP 429 as a rate limit, and a bot-detection challenge there carried no guidance.** The two messages the node writes for a 429 held no status code ("Too many requests. ..."), so `parseApiError` did not recognise them: the result item said `Error during web search: Too many requests. ...` where News and Video Search said `DuckDuckGo rate limit reached. ...`. Both now name the status ("Too many requests (HTTP 429). ...") and all four searches give the same rate-limit text (News and Video Search try their HTML fallback first, so it appears in their items only when the fallback finds nothing either). A challenge reached `error` in Web and Image Search as `Error during web search: DuckDuckGo returned a bot-detection challenge instead of web search results.`, without the duration and the advice the README quotes; the local back-off text after one arrived with the same `Error during ...:` prefix. `parseApiError` now returns the node's own wording for both, unprefixed. (A News or Video item that meets a challenge carries the back-off text, as before, because its HTML fallback is refused by the back-off the challenge just started.) A workflow that matched the old text of these items needs updating; the example workflows match on "challenge", "bot-detection", "rate limit" and "access denied", and each of the new texts contains at least one of them. For Web, Image and News Search the pair (the error the search throws, the text `parseApiError` makes of it) is now covered by `itemErrors.test.ts`.
- **The README's Error Behavior section quoted messages the result item's `error` does not hold.** The image-search 403 text never reached `error` (it reads `Access denied. DuckDuckGo may have detected unusual search patterns.`; the longer text is the first line of the stack trace in `errorDetails` with Debug Mode on), and the VQD and parser-failure texts were quoted without their `Error during ...:` prefix. The section now lists what `error` contains for a challenge, 429, 403 and 400, the VQD and parser failures, and says where a refused address in Extract Page Content (`error`) and in the Fetch Page Content option (`pageContentError`) appears.

---

## [32.17.1] - 2026-10-17

### Added

- **A seventh example workflow: find alternatives to a software product.** `docs/examples/07-software-alternatives.json` takes a product name from a form, searches DuckDuckGo once, reads the top result pages, and shows a table of alternatives: for each, the separate sites that list it and a sentence quoted from one of them. Code keeps pages that list alternatives, leaves out the product's own site and uses one page per site; it keeps a name the model proposes only if its sentence is copied from that page, and does not count a site's vote for its own tool. It needs a credential for the AI model (OpenRouter by default); the search side needs none.

### Fixed

- **Examples 5 and 6 discarded findings whose source id was not exactly `S1`, and did not recognise an "Access denied" search failure as a block.** The id was matched as the exact string, so a model that wrote `S1 k3j9x2` (the marker's per-run code), `[S1]` or `Source 1` had every finding from that source discarded; the number is now read from the start of the id. A search that failed with `Access denied. DuckDuckGo may have detected unusual search patterns.` (what the node reports for an HTTP 403) was reported as a search that found nothing (example 5: "nothing usable found", with advice to rephrase the question; example 6: "No later-dated figure found in 0 pages read"); it is now recognised as a block, like the bot-detection and rate-limit messages. The repo files change; copies already imported into n8n, including the ones published on n8n.io, keep the old behaviour until they are replaced.
- **The README said example 5 keeps only quotes that are really in the page.** It also accepts a quote from the search snippet when the page could not be read (the evidence it gives the model says which kind each source is). The README row now says so; examples 6 and 7 count only pages that were read, as their rows say.
- **An error message that only contained 400, 403 or 429 was taken for that HTTP status.** `parseApiError` looked for the bare digits (400 and 403 for the search operations, 429 for every operation), so an unrelated failure such as an OpenSSL error with a thread id like `140403288340288`, a longer code like `14030`, or a port number was reported as "Access denied. DuckDuckGo may have detected unusual search patterns." (or as a rate limit or a bad request), which a caller reads as a block. The digits now count only when the message names them as a status, for example `status code 403`, `status: 403`, `HTTP 403`, `403 Forbidden`, `429 Too Many Requests`. A 400, 403 or 429 written in one of these forms, as this node and axios write them, gets the same message as before; a message with the digits in any other form no longer matches and goes on to the remaining checks and then to `Error during <operation>: <message>`.

### Changed

- **The README links the published templates.** Rows 6 and 7 now link n8n.io/workflows/20511 and n8n.io/workflows/20738, and row 5 uses the number-only address (n8n.io/workflows/20413), which keeps working when n8n changes a template's title.
- **Development dependencies updated:** `@typescript-eslint/parser` 8.71.0 to 8.71.1 and `prettier` 3.9.9 to 3.9.10. Neither is part of the published package.

---

## [32.17.0] - 2026-10-06

### Added

- **A fifth example workflow: a cited research report.** `docs/examples/05-cited-research-report.json` takes a question from a form, plans three to five sub-questions, runs one Web Search with Fetch Page Content for each, and writes a report in which every claim cites the page it came from. Code, not the model, numbers the sources, keeps only quotes that are really in the page, accepts citations only to sources with a verified finding, leaves out sentences that cite nothing and builds the source list; with too little evidence the form says so instead of writing a report. It needs a credential for the AI model (OpenRouter by default); the search side needs none. Run end to end three times against the real services.
- **A sixth example workflow: find outdated statistics in an article.** `docs/examples/06-outdated-statistics.json` reads a published article with Extract Page Content, lists its dated figures, and searches for a later-dated figure for each. Code keeps a figure only if its sentence is in the article with the value and the year, drops forecasts, and keeps a later figure only if its quote is on the source page with the value and a later year close together; a different unit is flagged. The result is a review table of both sentences side by side - candidates for review, not corrections. It needs a credential for the AI model (OpenRouter by default); the search side needs none.

### Fixed

- **A page over 2 MB returned nothing but `ERR_BAD_RESPONSE`.** Extract Page Content and Fetch Page Content now read the first 2 MB and extract from that, with `pageContentTruncated: true` - the 2.7 MB Wikipedia article that template 6 could not read now gives its text. HTML left open by the cut - a comment, CDATA, a `<script>`, `<style>` or other raw-text element, an open `<svg>` or `<template>`, or a tag cut in half - is dropped rather than read as text (the legacy escaped script forms are not recognised); if the part read holds no text, the error says `No readable text in the first 2 MB of the page`. A body in an encoding the HTTP client did not decode is refused (`Unsupported content encoding: …`) instead of read as garbage. Any other `ERR_BAD_RESPONSE` now keeps the reason the HTTP client gave (`ERR_BAD_RESPONSE: <reason>` where 32.16.0 gave the bare code), and a body that breaks off mid-read is no longer reported as `HTTP 200`.
- **A server sending a byte at a time could hold a page fetch open indefinitely.** The HTTP client's timeout was an idle timer that every byte reset, and the search waited on that one page. `pageContentTimeout` now covers the whole download - connecting, redirects and body - and stops it with `Timed out after Nms`. A slow page that used to finish because bytes kept arriving can now time out; raise `pageContentTimeout` if that matters.
- **Crafted HTML could freeze n8n.** Extraction ran on n8n's main thread, and some input is very slow to parse: 1,000 nested `<div>`s (11 KB) took 5-9 s in Readability and 2,000 took two minutes on the maintainer's machine, and an unclosed `<script>` flood of about 1.6 MB takes around a minute in the regex fallback. An AI agent using the node as a tool can be steered to such a page. Extraction now runs in a worker thread, one page at a time, stopped after 10 s (`Page took too long to process (over 10 s)`) or when its 512 MB heap runs out (`Page needs too much memory to process`); the 10 s are separate from `pageContentTimeout`. If the worker script cannot be loaded, extraction runs on the main thread as before, without the time limit.
- **The README said a rate-limited search raises an error.** It does not: Web, News, Image and Video searches return an item with `success: false` and an `error` field whatever Error Handling is set to, and Search Suggestions and Extract Page Content do the same under the default Error Handling. The README now says so, and tells you to branch on `error`. The Web Search parser-failure note said the node throws; it returns an error item too.

---

## [32.16.0] - 2026-09-25

### Added

- **News and Video fetch more than one page.** Asking for more results than DuckDuckGo's first page holds now fetches further pages, up to five in all. They are requested the way DuckDuckGo's own results page requests them — a same-origin request with a Referer — which is what a live test found DuckDuckGo serves; the navigation-style requests duck-duck-scrape sent were refused for later pages in our tests, most clearly when page 1 had just been served and page 2 was asked for at DuckDuckGo's own next-page URL. Each next page is the one DuckDuckGo names itself: News stepped in fixed pages of 30 whatever a page held (Video, checked after release, by 60), so counting results would drift. Results DuckDuckGo repeats across pages are dropped (a live second page repeated 12 of its 22). A request the first page already satisfies costs what it did before: one request for the token and one for the page.

  Checked live with this code at the node's defaults — Strict and all time, sent as `p=1` and `df=a`: a request for 45 News results fetched three pages (`s=0`, `30`, `60`) and returned 45 results, none repeated, with no fallback and no warning. Video's first page alone held 45 or more, so Video's second page had not been exercised live when this was released; a check made after the release, with this code, fetched 100 videos over two pages, none repeated.

  Only the offset is taken from DuckDuckGo's next-page pointer. The request itself is always rebuilt from the node's own settings, so a later page cannot come back under a different Safe Search level, region or time filter, and nothing is fetched from a URL DuckDuckGo supplied.

### Changed

- **News and Video no longer use duck-duck-scrape.** The library could not page with DuckDuckGo's current tokens ([Snazzah/duck-duck-scrape#149](https://github.com/Snazzah/duck-duck-scrape/issues/149)) and in our tests DuckDuckGo refused its style of request for later pages, so the node now makes these requests itself, as it already did for Web and Image search. Results keep exactly the shape they had: a test runs the library's own mapping on the same answer and requires the two to match, entity decoding included, which is now done by `html-entities` — the same package the library used, now a direct dependency. duck-duck-scrape is no longer installed with the node.

- **A block on the News or Video request is now recognised where it happens.** The page is checked for DuckDuckGo's challenge before its status or JSON is trusted, so a block starts the local back-off at once instead of first sending a fallback request into it.

---

## [32.15.3] - 2026-09-24

### Fixed

- **Safe Search was never applied when News or Video fell back to the HTML page.** That path put the setting in `s` — the parameter DuckDuckGo's search endpoints use for the result offset — and not in `kp`, where DuckDuckGo reads safe search and where Web Search already sent it. So no level took effect there, and Strict — the node's default — went out as `s=moderate`. It now sends `kp`: 1 for Strict, -1 for Moderate, -2 for Off.

- **The README gave Moderate as the Safe Search default; it is Strict**, on all four search operations, and has been since the first release. The README now says so, and the Moderate option's description in the node no longer calls it the default level. The default itself is unchanged: changing it would quietly loosen filtering for everyone who left the option alone.

- **News and Video cannot fetch a second page with DuckDuckGo's current tokens, and the warning about it made no sense.** Asking for more results than DuckDuckGo's first page holds returned the first page with a warning ending in `4-1429… is an invalid VQD!`. The cause, established live: DuckDuckGo's tokens now have one dash, and duck-duck-scrape 2.2.7 — the latest release — checks for two before using one, so every later page is refused locally and never sent. Reported upstream as [Snazzah/duck-duck-scrape#149](https://github.com/Snazzah/duck-duck-scrape/issues/149). Requested directly with the library's headers, bypassing its check, later pages were refused by DuckDuckGo with 403 four times out of four, including once at DuckDuckGo's own next-page URL. A request shaped like the one DuckDuckGo's own page sends for the next page — a same-origin XHR with a Referer — did succeed, found after this release was prepared. So for now News and Video return one page. For News that held 26 to 30 results in our tests; Video's page size has not been measured.

  The warning now says that plainly and names the upstream issue. Because every run would stop in the same place, the answer is cached like any other, instead of fetching page 1 again on each run only to be refused page 2 again.

- **The paging itself is corrected for when it becomes possible.** Both loops asked for page 2 at offset 10 whatever page 1 held. The next page is now requested at the number of results received so far. That is not always DuckDuckGo's own figure — after a 28-result page it named 30. If a page never holds more than DuckDuckGo's step, as both samples suggest, the count can fall short of its offset but not pass it, and falling short is the safe way to be wrong: a result or two is fetched again and dropped as a repeat, where an offset past DuckDuckGo's would skip results unseen. Repeats are compared by URL with tracking parameters removed, the way the output shows them. None of this runs until a second page can be fetched — and the live test that later fetched one showed the offset rule still needs changing: DuckDuckGo stepped by 30 after pages of 26 and 22, and its second page repeated 12 results of the first.

- **The troubleshooting note in the README gave the wrong range for `maxResults`.** It said 1 to 50; the four search operations accept 1 to 100. Fifty is the limit for Search Suggestions.

### Changed

- **How many pages are fetched follows the page size DuckDuckGo actually returned**, never more than five in all, rather than assuming ten per page.

- **A result set cut short by the page limit says so**, on the canvas and in the log, like one cut short by a failure. The limit is at most five pages, fewer when each page is large. The answer is still cached, because every run would stop at the same place — and a cache hit repeats the warning, so a short list served from the cache is not silent either. A page that brings nothing new is reported too, and not cached.

- **Return Raw Results** for News and Video returns the collected pages with repeats removed.

---

## [32.15.2] - 2026-09-23

### Fixed

- **News and Video returned a short result set without saying why.** When Maximum Results is set higher than DuckDuckGo's first page holds, the node fetches further pages one at a time. If a later page failed - the request threw, or DuckDuckGo answered without the token needed to continue - the node kept the pages it already had and returned them with nothing said: no error, no log line, nothing on the canvas. Asking for thirty and getting ten looked exactly like DuckDuckGo having only ten.

  That is the same shape as the worst bug this node has had. DuckDuckGo's HTTP 202 challenge page returned *empty* results silently until 32.12.0; this returned *partial* results silently.

  Partial results are still returned - ten real results beat none - but now the node logs a warning and, on n8n versions that support execution hints, shows one on the canvas: how many it asked for, how many it got, and what stopped it. Genuine exhaustion, where DuckDuckGo simply has no more results, is not a failure and is still reported as nothing at all.

  A truncated answer is also no longer written to the cache. Caching it would have served the shortfall for the whole TTL without a request, and without the failure left to explain it.

- **Video search did not log a failure of its primary path.** News logs `Primary news search failed: ...` before falling back; Video did not. When the fallback then succeeded, nothing reached the workflow and there was no record that the primary path had failed at all.

### Changed

- **All four cache keys now include `maxResults`.** None of them did, so a cached ten-result answer was served to a later request for fifty and came back short with nothing to say so. On News and Video the cache hit skipped the pagination loop entirely; on Web and Image the results had already been cut to ten before being stored. The four operations behaved the same way and are fixed the same way.

- **The `Maximum Results` tooltip no longer reads as a promise.** All four operations now say "Maximum number of ... to return; DuckDuckGo may return fewer", matching the README.

---

## [32.15.1] - 2026-09-17

### Fixed

- **Security: an IPv6 spelling of a private address could get past the page-fetch guard.** `Extract Page Content` and `Fetch Page Content` refuse to fetch loopback, private and link-local addresses, because the node is usable as an AI Agent tool and the URL it is asked for is untrusted input. That guard judged IPv4-mapped IPv6 literals by matching the dotted form, `::ffff:127.0.0.1` — but `new URL()` normalises every IPv6 literal before the hostname is read, and the normal form is compressed hex: `[::ffff:169.254.169.254]` arrives as `::ffff:a9fe:a9fe`. The pattern was matching a string the URL parser never produces, so that branch had never once fired.

  In 32.15.0 and earlier, `http://[::ffff:169.254.169.254]/latest/meta-data/` — the cloud instance-credentials endpoint — and `http://[::ffff:127.0.0.1]/` were both accepted. An agent that could be steered into calling Extract Page Content with such a URL, including by text arriving inside search results, could have had the response handed back to it.

  The guard now parses the literal into its eight groups and compares numbers, so no spelling can step around it. IPv4-mapped (`::ffff:a.b.c.d`), IPv4-compatible (`::a.b.c.d`) and NAT64 (`64:ff9b::a.b.c.d`) forms are all judged on the address they carry. Link-local and unique-local are matched by range rather than by prefix text, which also closes `feb0::1` and the rest of `fe80::/10` above `fe80:`.

  **Redirects carried the same bypass and are fixed by the same change.** The guard already re-ran on every redirect target before following it, but the target reached it through the same URL parser and so arrived in the same compressed form — a page answering `302 → http://[::ffff:169.254.169.254]/` would have been followed. There is now a regression test for that path as well.

  Dotted IPv4, decimal (`http://2130706433/`) and hex (`http://0x7f000001/`) forms were never affected: the URL parser converts those to dotted-quad before the guard sees them. DNS names that resolve to private addresses remain out of scope, as documented.


### Removed

- **Dead pagination code.** `vqdPagination.ts`, `htmlParser.ts` and the private `_webSearchWithSuperPagination` method were never reachable: the method was marked `@ts-ignore - kept for potential future use` and carried its own note that it was unused, and nothing called it. Web Search has gone through `directWebSearch` for a long time. Together they were about 680 lines, and `vqdPagination.ts` was the file keeping a `duck-duck-scrape` import alive for no running code.

  Its test file went with them. Worth recording why it gave no cover: of the four tests it declared, **only two ever ran** — the `paginateWithVqd` block was commented out, with a note saying the pagination logic was "difficult to test accurately with mocks" and "works correctly in production", for a function production never called.

  Nothing about the node's behaviour changes. The published package is two files and 18 kB smaller.

---

## [32.15.0] - 2026-09-12

### Changed

- **CI now fails on a package that would ship the wrong files.** Every GitHub release from v32.7.0 attached an archive carrying compiled tests, and nothing noticed until the two were compared by hand. `npm run check-package` reads `npm pack --dry-run` and asserts that nothing outside `dist/` ships beyond the three files npm always includes, that no compiled test, source map or TypeScript file is present, and that the node entry point and icon are. The release workflow runs the same check after its production build and before publishing, because a tag can be pushed before CI finishes or at a commit whose CI failed, and an npm version cannot be taken back.
- **CI reports what actually ran.** The test and suite counts and the coverage table are written to the run summary, so a claim about the suite can be checked against the run that produced it rather than a README that may have drifted.
- **CI steps have timeouts.** There were none, so a hung step would have held a runner for the six-hour default.
- **A failed search now reports the status code DuckDuckGo returned.** The search helpers used to catch an HTTP failure and throw a plain `Error` carrying only a sentence, so the status code and the response body were discarded before anything could show them. A rate-limited run said "Too many requests" and nothing else. Those failures are now `NodeApiError`, which keeps the status code and the response alongside the same wording, and the node no longer re-wraps them on the way out — re-wrapping would have kept the message and dropped everything else.

  A failure where the request never got an answer at all — a timeout, an unresolvable host, a refused connection — has no HTTP context to keep, and `NodeApiError` would have replaced the node's wording with its own generic text for those codes. They are `NodeOperationError` instead, so "Web search request timed out. Please try again." still reads exactly as it did.

  Four re-throws are deliberately left as they are: two carry an already-worded error (a parser failure, a bot-challenge message) whose guidance is the point of it, and two are the image-search retry, which inspects the original error's status to decide whether to refetch the token. Wrapping either kind would cost more than it gained.

- **Debug output goes to the n8n log instead of the server console.** Debug Mode used to print JSON lines to standard output, which put them in the host's log with no execution context attached, and n8n Cloud does not permit console output from a community node at all. The same entries now go through n8n's own logger: errors as errors, warnings as warnings, everything else as debug. Turning Debug Mode on and off behaves exactly as before.

  Three diagnostics that were **not** gated by Debug Mode — a primary news search failing before a fallback, and either fallback failing after it — were deliberately always-on so the cause stays visible when the fallback succeeds and no error reaches the workflow. They still are, now as warnings on the n8n logger rather than console lines.

  Console calls in the fallback and direct-search modules were removed outright rather than rerouted: each one duplicated a message the function was already returning or throwing, so nothing is lost.
- **Timers use n8n's `sleep` helper.** `setTimeout` is unavailable to community nodes on n8n Cloud. Behaviour is unchanged.
- **`inputs`/`outputs` use `NodeConnectionTypes.Main`** rather than the `'main'` string literal.
- **`package.json` declares `peerDependencies: { "n8n-workflow": "*" }`** and no longer carries a `resolutions` field. The field was yarn-only boilerplate; npm never applied it, and the lockfile records no override from it.

  Taken together these cut the violations reported by `@n8n/scan-community-package` against the published package from 57 to 10 — and all 10 that remain are the runtime dependencies, which is a separate piece of work.

---

## [32.14.0] - 2026-09-09

### Added

- **New option: Ranking Rules.** Reorder or drop results by where they came from, applied locally to results the node has already fetched — no extra requests, no service, nothing leaves the process. Available on Web, News and Video Search. Each rule matches a **Domain** (subdomains included) or a **URL Contains** substring, and **Boosts**, **Downranks** or **Discards** what it matches.

  Rules are checked in order and the first match wins, so a boost for `docs.example.com` above a discard for `example.com` keeps the documentation and drops the rest — something no fixed precedence between effects could express. Ordering is three stable buckets rather than a score, so there is no weight to tune and unmatched results stay exactly where DuckDuckGo put them. Rules run **before** the cut to `maxResults`, not after, which is the point of doing this in the node at all. On Web Search, which fetches everything the request returned and cuts afterwards, a discard is backfilled and you still get the number you asked for; News and Video fetch about as many as you asked for, so a discard there can leave you short and Maximum Results has to be raised to compensate. `position` is renumbered to match, where results carry one. A result with no URL, or one that does not parse, is never discarded by a rule it had no chance to match.

---

## [32.13.0] - 2026-09-09

### Added

- **Image search now sends one request instead of two.** The VQD token DuckDuckGo requires is only handed out in a search page, so each image search fetched that page purely to read the token before making the request that returns results. The token is reusable, so it is now kept for up to an hour, per query and per client, and the page fetch is skipped while one is held — the rate limit that gets an IP blocked counts requests rather than searches, so halving them is the cheapest protection available. Previously a token was reused only between input items of a single execution and discarded when the execution ended.

  A token DuckDuckGo has stopped accepting no longer surfaces as an error: `directImageSearch` fetches a fresh one and retries once, and returns whichever token worked. A 403 that turns out to be a bot-detection block rather than a stale token is reported and starts the back-off instead of being retried. The stored token is also taken as it is used and written back only after the request it served succeeded, so a failed run cannot leave a bad token behind for the next one. Nothing is configurable and nothing is written to disk; the token lives in memory for the life of the n8n process.

- **Result URLs now have advertising click identifiers removed.** `utm_*`, `fbclid`, `gclid`, `msclkid`, `mc_cid` and the rest of that family are stripped from `url` on Web, News and Video results. Deduplicating results across runs compares URLs, and the same article carrying a different `utm_campaign` each time compared as a different page; it also keeps tracking strings out of what an AI Agent writes downstream. The rule is narrow on purpose: the path, the fragment, the order of the surviving parameters and every unrecognised parameter are untouched, names that sites use for real (`ref`, `source`, `id`) are never removed, and every byte that survives is the byte DuckDuckGo returned - only the matching segments are cut out of the query rather than the query being rebuilt, which would re-encode what remains (`?q=a%20b` into `?q=a+b`, `~` into `%7E`) and produce a different URL for a server that signs its query. A URL carrying an AWS, Google Cloud Storage or CloudFront signature is returned whole, since removing any parameter would invalidate it. A URL that does not parse, or is not `http(s)`, is passed through rather than dropped. Image results are not normalised at all, because a query string on an asset URL is often a CDN signature.

### Fixed

- **The in-memory cache no longer grows without bound.** Expiry was only noticed when the same key was read again, and `pruneExpiredEntries()` had no caller, so keys written once and never read back were kept for the life of the process. A write now sweeps out anything expired once the store passes 256 entries, and at most once a minute - size alone would make every write walk a full store of still-live entries.

- **Image Search now reports a bot-detection challenge instead of returning nothing.** The challenge check ran only on the page fetched to obtain the VQD token, not on the `i.js` request that actually carries the results — and it was skipped entirely when a caller supplied a token, as pagination does. A challenge arriving there is HTML in place of JSON, which has no `results` property and so parsed to an empty set: the exact silent failure 32.10.0 was written to end, still live on one path. It now raises the challenge error and starts the local back-off like every other search path, whether the block arrives as HTTP 202 or as 403. **Upgrade note:** an image search blocked this way now returns an error item where it previously returned success with an empty result list, so a workflow branching on `success` or on an empty list will take a different branch.

### Changed

- **The README leads with the rate-limit behaviour** rather than explaining it 500 lines in, so the first thing a reader learns is what an empty result set does and does not mean.

---

## [32.12.2] - 2026-09-07

No functional changes to the node. Release, documentation and example-workflow work only.

### Changed

- **Releases now publish from CI with npm provenance.** The tag-triggered workflow publishes the package itself, attaching a signed attestation that the tarball was built from this repository at a known commit. It refuses to publish if the tag and `package.json` disagree, publishes before creating the GitHub release so a failed publish cannot leave a release advertising a version that never reached npm, and skips publishing when the version already exists so a rerun can still reach the release step. Prerelease tags go to the `next` dist-tag rather than `latest`, and a stable tag takes `latest` only if it is newer than the version `latest` already points at. Setup and troubleshooting are documented in `docs/RELEASING.md`.
- **The example workflows now carry sticky notes** explaining what each one does and how to adapt it, and their titles were rewritten to the form n8n's template library expects.

### Fixed

- **The release asset now matches what is published.** The workflow packed the tarball after a plain `npm run build`, so every GitHub release since v32.7.0 attached a 44-file archive containing compiled test files and `tsbuildinfo`, while npm received the 25-file production build. The asset is now packed after `build:prod`.
- **The GitHub release body is now this version's notes only.** `RELEASE_NOTES.md` is a cumulative history and the whole file was attached, so v32.12.1 went out with 623 lines opening on the v32.12.0 heading. The release now uses the section matching the tag, and fails if that section is missing rather than publishing another version's notes.
- **A tag npm would rewrite is now rejected.** npm canonicalises the manifest version before publishing, so a tag carrying build metadata (`v33.0.0+build-1` → `33.0.0`) or a non-canonical prerelease identifier (`v33.0.0-01` → `33.0.0-1`) would have reached the registry under a different version than the tag and the release asset claimed.

---

## [32.12.1] - 2026-09-07

### Fixed

- **The back-off now gates the News and Video primaries too.** 32.12.0 refused requests during the back-off on the Web, Image and fallback paths, but News and Video call `duck-duck-scrape` first — so every execution still sent one request from an IP DuckDuckGo had already blocked, which is exactly what the back-off exists to prevent.
- **A challenge reported by the fallback now reaches the user.** The News and Video error item was built from the earlier primary failure, so the bot-challenge message and its countdown were replaced by a generic error. The challenge message is now preferred, and the remaining-seconds text survives the typed error instead of being overwritten by its canned wording.

### Documentation

- Corrected the news-monitor example: it advertised `retryOnFail`, which never fires for News or Video because those operations emit an error item rather than failing the execution. It now branches on the `error` field, and the README says so.

---

## [32.12.0] - 2026-09-07

### Changed

- **The node now backs off after a bot-detection challenge.** Once DuckDuckGo serves a challenge, further search requests are refused locally for about a minute instead of being sent, with an error stating how many seconds remain. Every request made during a block is wasted, adds load to a service that has just said stop, and prolongs the block for everyone sharing that outbound IP — which on n8n Cloud means other tenants. The window is deliberately far shorter than the block itself, so the node throttles rather than stops: roughly one probe per minute goes out, and normal operation resumes within a minute of the block lifting.

  This completes the fallback-amplification fix started in 32.10.0. A challenge seen by Web Search now also holds back the News/Video fallback, which previously could not tell a challenge from any other failure because its primary path (`duck-duck-scrape`) fails opaquely.

---

## [32.11.0] - 2026-09-06

### Added

- **New operation: Search Suggestions (autocomplete).** Returns DuckDuckGo's query suggestions for a partial search term via its public suggestion endpoint — no VQD token, no key, and a very small payload. Options: `maxResults` (default 10), `region`, and `splitIntoItems` to emit one n8n item per suggestion instead of a single item holding the list. Useful for query expansion, keyword research, and offering an AI Agent alternative phrasings before it commits to a search.

  This endpoint was **the surface least affected by rate limiting** during endpoint testing, so it often still answers when Web Search is temporarily blocked — a deliberate companion to the challenge detection added in 32.10.0. Both response shapes DuckDuckGo has returned (the `type=list` pair form and the `{ phrase }` object form) are handled, and an unfamiliar shape degrades to an empty list rather than throwing.

---

## [32.10.0] - 2026-09-06

### Fixed

- **Bot-detection challenges are no longer reported as "no results".** DuckDuckGo answers a client it considers automated with a human-verification page served as **HTTP 202**. Because 2xx is a success status, that page was parsed, no result blocks were found, and an **empty array was returned with no error**. `directSearch.ts` also encoded the assumption that "HTTP 202 = genuine no-results page", which is what silently swallowed it — DuckDuckGo uses 202 for both, so the response body is now inspected before the status is trusted. This is the root cause behind the long-standing "web search returns nothing" and "empty results after 2 or 3 executions" reports. The node now throws a named, non-retryable `BOT_CHALLENGE` error explaining that the instance's IP is temporarily blocked. Detection runs only where parsing already produced zero results, so text inside a real result can never trigger it.
- **The News/Video fallback no longer masks a challenge.** It reports `challenged: true` instead of `success: true, noResults: true`, so an IP-level block is no longer indistinguishable from an empty result set.
- **VQD extraction no longer depends on a single pattern.** Image search matched only `vqd=<digits>` and could not match the JSON form `"vqd":"…"` DuckDuckGo has been moving toward. Every known shape is now tried.

### Security

- **Page fetching refuses addresses that are not publicly routable.** `fetchPageContent` previously retrieved any caller-supplied URL with no scheme or host validation. Because the node is exposed to AI agents (`usableAsTool`), and an agent can be steered by text arriving inside the search results the node itself returns, that URL is untrusted input. It could be used to make the n8n host read its own API (`127.0.0.1:5678`), cloud instance metadata (`169.254.169.254`) or internal services, and return the contents to the model. Non-`http(s)` schemes and loopback, `.localhost`, `0.0.0.0`, `127.0.0.0/8`, `169.254.0.0/16`, RFC 1918, CGNAT and IPv6 loopback/link-local/unique-local addresses are now refused, and **every redirect hop is re-checked**. Known residual risk: DNS rebinding is not covered, because the checks are literal-address based and do not resolve DNS.

### Documentation

- README documents the bot-detection challenge, what triggers it, how to reduce it, and the refused-address behaviour.

---

## [32.9.2] - 2026-06-25

### Changed

- **Dependencies:** updated `@mozilla/readability` 0.5.0 → 0.6.0, the engine behind Fetch Page Content and the Extract Page Content operation.
- **Tooling:** migrated ESLint to the flat-config format (`eslint.config.js`, ESLint 9), and the main node file is now linted. This tidied parameter descriptions (consistent final periods, a "Whether" boolean description) and the node input/output declarations — no runtime behaviour change.
- **Dev dependencies:** glob 13.0.6, n8n-core 2.16.1, prettier 3.8.4, rimraf 6.1.3, ts-jest 29.4.11.

---

## [32.9.1] - 2026-06-24

### Changed

- **Dependencies:** bumped `axios` from 1.13.5 to 1.18.1 (bug and security fixes).
- **CI:** updated GitHub Actions — `actions/checkout` 4→7, `actions/setup-node` 4→6, and `softprops/action-gh-release` 2→3 (clears the deprecated Node 20 runner warnings). No change to the published package or runtime behaviour.

---

## [32.9.0] - 2026-06-24

### Added

- **New operation: Extract Page Content.** Give the node any URL and it fetches the page and returns the main text (`content`) plus optional metadata, using the same three-tier extractor (Readability → DOM heuristic → regex) as search. Turns the node into a "read any page" tool for AI agents.
- **New operation: Instant Answer.** Queries DuckDuckGo's official, free, no-key Instant Answer API and returns a direct `answer`, `abstract` (Wikipedia-style summary), `definition`, `relatedTopics`, image, source, and type.
- **Page metadata for Fetch Page Content.** A new **Include Page Metadata** sub-option adds `pageTitle`, `pageAuthor`, `pagePublished`, `pageExcerpt`, and `pageSiteName` (from Readability) to Web and News results when the page is an article.

All three are free, require no API key, and add no paid or external dependencies (they reuse axios + the existing extractor / DuckDuckGo's own endpoints).

---

## [32.8.0] - 2026-06-24

### Added

- **Page content extraction now also works for News Search.** The opt-in **Fetch Page Content** option (and its `pageContentMaxResults` / `pageContentMaxLength` / `pageContentTimeout` controls) is now available on News Search, fetching each article's page and extracting its main text into `pageContent`. The same three-tier extractor (Readability → DOM heuristic → regex) and per-result error handling apply. Web and News now share a single enrichment path.

---

## [32.7.0] - 2026-06-23

### Added

- **Optional page content extraction for Web Search.** A new opt-in **Fetch Page Content** option fetches the top-N result pages and extracts their main readable text into a `pageContent` field, with `pageContentMaxResults` (default 3), `pageContentMaxLength` (default 2000), and `pageContentTimeout` (default 8000 ms) controls. Extraction is three-tiered: Mozilla Readability (over a linkedom DOM) for clean article text, a DOM heuristic that drops menus by link density when Readability finds no article, and a regex heuristic as a last resort (adds the `@mozilla/readability` and `linkedom` dependencies). It is off by default; when enabled it makes HTTP requests to third-party result sites (the only path that contacts non-DuckDuckGo hosts). Per-page failures are reported via `pageContentError` / `pageContentTruncated` and never abort the search.

---

## [32.6.0] - 2026-06-23

### Removed

- Removed 8 dead modules never reachable from the node entry point
  (`apiClient`, `multiBackendSearch`, `reliabilityManager`, `searchFilters`,
  `rateLimiter`, `proxy`, `errorHandler`, `telemetry`) and their dead tests.
  The removed `apiClient`/`multiBackendSearch` code contained an unused
  third-party SearchAPI.io client path; it never executed and is now gone.
- Dropped unused dependencies: `https-proxy-agent`, `socks-proxy-agent`
  (production), `uuid`, `@types/uuid`, `@types/express`,
  `@types/request-promise-native` (dev), and the `semantic-release`
  toolchain (with `.releaserc`), which CI no longer used.
- Removed the redundant top-level **Locale** node option; locale is now
  set per operation via the **Region** option (saved `locale` values are
  silently ignored).

### Changed

- **Default locale/region is now `wt-wt` (worldwide).** The global Locale
  dropdown now uses the same correct DuckDuckGo region codes as the
  per-operation Region option; the previous default `en-us` was an invalid
  code that DuckDuckGo silently ignored.
- `main` now points at `dist/nodes/index.js`, so `require()` of the package
  resolves correctly.

### Fixed

- Restored canonical MIT license text so the project license is detected
  as MIT.

### Tests / CI

- Added unit tests for the `cache` and `processors` modules.
- Bumped GitHub Actions (`checkout` v4, `action-gh-release` v2); added
  Dependabot config, a security policy, and issue templates.

---

## [32.5.2] - 2026-05-18

### Fixed

- Improved News fallback query construction by replacing the broken hard-coded `site:` OR chain with a user-query-dominant `${query} news` fallback
- Added exact token-level relevance filtering for News fallback results to prevent unrelated generic BBC/CNN-style results
- Prevented short-token substring false positives, e.g. `AI` no longer matches unrelated words like `Taiwan`, `said`, or `again`
- Preserved meaningful short query token `AI` as an explicit exact-token match
- Populated Image Search `source` from the image source page URL instead of returning an empty string
- Added diagnostic warning when primary News Search fails before fallback is attempted

### Tests

- Added News fallback query-construction tests
- Added News fallback relevance-filter tests for `n8n` and `AI`
- Added Image Search `source` field regression test
- Full suite: 257 tests passing

---

## [32.5.1] - 2026-05-17

### Fixed

- Filter sponsored/ad URLs from direct Web Search results (`duckduckgo.com/y.js`, `bing.com/aclick`, ad query params)
- Normalize DuckDuckGo `/l/?uddg=` redirect URLs to final destination URLs
- Prevent malformed `https:////duckduckgo.com/...` fallback URLs
- Re-filter decoded redirect targets so ads hidden inside `uddg` are dropped
- Fix News fallback dates: use `date: null` instead of synthetic millisecond timestamps
- Fix News fallback descriptions: preserve fallback body text when available

### Removed

- Removed inert `Enable Telemetry` UI option
- Removed telemetry runtime reads/call sites from the node execution path

### Tests

- Added direct web-search ad/redirect normalization coverage
- Added fallback parser ad/redirect normalization coverage
- Added News fallback date/description regression coverage
- Added stale `enableTelemetry` regression coverage
- Full suite: 242 tests passing

---

## [32.5.0] - 2026-05-17

### Breaking / Migration

- `snippet` field removed from Web Search output — use `description` (identical content)
- `favicon` field removed from Web Search output — was always an empty string
- `DuckDuckGoApi` credential type removed from package registration (`n8n.credentials: []`)
- Removed UI options (silently ignored if present in saved workflow JSON — no migration required):
  - `useApiKey` — credential was never read
  - `searchBackend` — dispatch logic was never implemented
  - `proxySettings` — proxy agent was never applied to HTTP requests
  - `reliabilitySettings` — search calls were never wrapped with retry or circuit-breaker logic
  - Separate `searchFilters` collection — never read or applied
  - Web Search `timePeriod` — `df` parameter was not included in the request body
  - Image filter options (`size`, `color`, `type`, `layout`) — `i.js` filter behavior is undocumented and unreliable
  - Video filter options (`duration`, `resolution`, `publishedTime`) — removed with inert filter wiring

### Removed

- `credentials/DuckDuckGoApi.credentials.ts` deleted
- Hardcoded year query mutation removed — DuckDuckGo receives the exact query string entered

### Fixed

- News/video fallback overwrite bug: fallback success was being clobbered by a subsequent error item in the output array
- Duck-duck-scrape generic `"A server error occurred!"` string now caught and re-surfaced with a specific message
- Image VQD-missing: no longer returns fake/empty image URLs; now throws a named error
- Image HTTP 403: classified with a specific, actionable error message
- Web parser-failure: HTTP 200 large-body parse failures now throw a named error instead of returning an empty result silently

### Added

- `isFallback: boolean` field on all News and Video result items
- `syndicate: "DuckDuckGo Fallback"` on news fallback results
- `publisher: "DuckDuckGo Fallback"` on video fallback results
- `position` field on Web Search results (1-based rank)
- Per-execution VQD reuse for repeated same-query image searches (reduces redundant page GETs within one execution)

### Changed

- Package description updated to remove false enterprise reliability claims
- README fully rewritten: correct output field names, accurate error descriptions, no false reliability/filter/backend/credential claims
- All 214 tests passing

### Package

- `retry` removed from production dependencies (zero production imports)
- `uuid` moved to devDependencies (zero production imports; test-only)
- Compiled tests excluded from npm package (`dist/nodes/DuckDuckGo/__tests__/`)
- `dist/credentials/` excluded from npm package
- `dist/tsconfig.tsbuildinfo` excluded from npm package
- Packed size: ~45 kB (reduced from ~119 kB)

### Deferred

- Image filters: `i.js` `f` parameter is undocumented; smoke testing showed silent failures — deferred to a future release
- Web Search date filter (`df`): needs live verification before re-exposing in UI (done in 32.19.0 as the Web Search Time Period, stored as `timeFilter`)
- Full proxy support: requires dedicated implementation and security/privacy review
- Reliability/circuit-breaker: requires design decision before re-implementation

---



## [32.4.1] - 2026-02-13

### Documentation

- Remove internal docs (RELEASE_CHECKLIST, UPDATE_PLAN_STATUS)
- README: Remove version-specific labels
- Minor cleanup

---

## [32.4.0] - 2026-02-13

### Dependencies

**Upgrades**
- TypeScript 4.8 → 5.4
- Node.js engines: >=16 → >=18
- n8n-core, n8n-workflow: 1.14.1 → ^2.8.0
- axios: ^1.9.0 → ^1.13.0 (resolutions aligned)
- devDependencies: @semantic-release/*, glob, gulp, ts-jest, @types/request-promise-native, etc.
- eslint-plugin-n8n-nodes-base: ^1.16.6

**Documentation**
- README: Search backends section (Web/Image vs News/Video)
- README: Enhanced Empty Results troubleshooting with backend + reliability tips

### Compatibility

- n8n 2.x compatible
- TypeScript 5.x
- Node.js 18+

---

## [31.0.0] - 2025-11-11

### 🚀 **Major Release - Agent-Ready & Production-Grade Reliability**

This is a major upgrade that transforms the DuckDuckGo Search node into a production-grade, AI Agent-ready tool with enterprise-level reliability features.

#### ✨ **New Features:**

**🤖 AI Agent Integration**
- **Agent Tool Support**: Node is now usable as an AI Agent tool in n8n workflows
- **Simplified Interface**: Clean, minimal input contract optimized for LLM consumption
- **Structured Output**: Predictable output format designed for agent consumption
- **Tool Description**: AI-friendly parameter descriptions for better agent understanding
- Enable via environment variable: `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true`

**🛡️ Advanced Reliability System**
- **Adaptive Backoff**: Automatically backs off when consecutive empty results are detected
- **Jittered Delays**: Random jitter prevents thundering herd problems in parallel execution
- **Circuit Breaker**: Automatic failure detection and recovery mechanism
- **Retry Logic**: Configurable retry attempts with exponential backoff
- **Operational Metrics**: Real-time tracking of requests, failures, and performance

**⚙️ Reliability Configuration**
- Empty Result Threshold: Configure when to trigger adaptive backoff
- Backoff Settings: Control initial delay, maximum delay, and multiplier
- Jitter Range: Set minimum and maximum random delays
- Circuit Breaker: Configure failure threshold and reset timeout
- Retry Behavior: Set maximum retries and delay between attempts

**📊 Observability & Monitoring**
- Circuit state monitoring (CLOSED, OPEN, HALF_OPEN)
- Request and response metrics tracking
- Average response time calculation
- Empty response rate tracking
- Backoff activation counts
- Circuit breaker trip events
- Retry attempt tracking

#### 🔧 **Improvements:**

**Performance**
- Optimized parallel request handling
- Reduced rate limiting issues through intelligent backoff
- Better resource utilization with circuit breaking
- Improved response times under load

**Stability**
- Handles bursty workloads gracefully
- Prevents cascading failures with circuit breaker
- Automatic recovery from transient errors
- Resilient to DuckDuckGo rate limits

**Developer Experience**
- Comprehensive test suite (132 passing tests)
- Production-ready error handling
- Clear operational signals
- Extensive documentation

#### 📚 **Technical Enhancements:**

**New Modules**
- `reliabilityManager.ts`: Complete reliability management system
- Comprehensive test coverage for reliability features
- Global reliability manager for cross-request coordination

**Configuration**
- Backward compatible - all features are opt-in
- Sensible defaults that work out of the box
- Fine-tuning options for advanced use cases

#### 🎯 **Use Cases:**

**AI Agent Workflows**
- Use as a search tool in AI agent workflows
- Reliable search results for agent decision-making
- Structured data perfect for LLM processing

**High-Volume Search**
- Handle parallel searches from multiple workflows
- Automatic rate limit management
- Graceful degradation under load

**Production Workloads**
- Enterprise-grade reliability
- Automatic failure recovery
- Performance monitoring

#### ⚡ **Breaking Changes:**

None - this release maintains full backward compatibility while adding new opt-in features.

#### 🐛 **Bug Fixes:**

- Improved handling of empty result scenarios
- Better error messages for rate limiting
- Enhanced parallel request coordination

#### 📦 **Dependencies:**

No new external dependencies added - all reliability features built with native capabilities.

---

## [30.0.4] - 2025-06-29

### 🎉 **Initial Release - Complete DuckDuckGo Search Integration for n8n**

#### ✨ **Core Features:**

**🔍 Web Search**
- Advanced web search with comprehensive result parsing
- Support for multiple result formats (title, URL, description, hostname)
- Intelligent query enhancement for better search results
- Clean HTML content extraction with proper text normalization

**🖼️ Image Search**
- High-quality image search with thumbnail and full-size URLs
- Rich metadata including dimensions, source, and title
- Support for various image formats and sources
- Efficient image result processing

**📰 News Search**  
- Real-time news search from diverse sources
- Publication date and source information
- News-specific filtering and sorting options
- Clean news content extraction

**🎥 Video Search**
- Comprehensive video search across platforms
- Video metadata including duration, views, and publish date
- Thumbnail extraction and video source information
- Support for various video platforms

#### 🛠️ **Advanced Capabilities:**

**⚙️ Search Configuration**
- Customizable result limits (1-50 results per search)
- Multiple language and region support
- Safe search filtering options
- Search operator support for advanced queries

**🌐 Locale & Region Support**
- 50+ language/region combinations
- Automatic locale detection and handling
- Customizable regional search preferences
- Multi-language result processing

**🔧 Advanced Query Processing**
- Smart query enhancement and optimization  
- Search operator parsing (`site:`, `intitle:`, `filetype:`, etc.)
- Query validation and error handling
- Special character and encoding support

**🚀 Performance & Reliability**
- Built-in rate limiting and retry mechanisms
- Efficient HTTP client with timeout handling
- Comprehensive error handling and recovery
- Memory-efficient result processing

**🔒 Privacy & Security**
- No API keys required - completely free to use
- Direct DuckDuckGo integration without third-party services
- Privacy-focused search without user tracking
- Secure HTTP client configuration

#### 📊 **Technical Specifications:**

**🏗️ Architecture**
- TypeScript implementation with full type safety
- Modular design with separate search modules
- Comprehensive test coverage (97 tests)
- Clean code architecture following n8n standards

**🔌 Integration Features**
- Seamless n8n workflow integration
- Input/output parameter validation
- Error handling with descriptive messages
- Consistent data structure across all search types

**⚡ Performance**
- Optimized HTML parsing algorithms
- Efficient memory usage
- Fast response times
- Minimal dependencies

#### 🎯 **Use Cases:**

- **Content Research**: Gather comprehensive web content for analysis
- **Image Collection**: Build image databases and galleries
- **News Monitoring**: Track news and updates on specific topics  
- **Video Discovery**: Find relevant video content across platforms
- **SEO Research**: Analyze search results and content strategies
- **Market Research**: Gather competitive intelligence and trends
- **Academic Research**: Collect scholarly and reference materials

#### 🚀 **Getting Started:**

1. Install the node package in your n8n instance
2. Add the DuckDuckGo Search node to your workflow
3. Configure your search type and parameters
4. Execute and process the results

**Ready to use immediately - no setup or API keys required!**

---

*This project provides a complete, privacy-focused search solution for n8n workflows using DuckDuckGo's powerful search capabilities.* 
