# v32.22.3 — All libraries are part of the package

**Release Date:** 2026-12-24

**Nothing about how the node works changes.** This version keeps the Update button of n8n working in the future.

---

## What changed

- **npm no longer installs any library beside the node.** 32.22.2 put `linkedom`, the library that broke the update to 32.22.1, into the package. The others (axios, `html-entities`, `turndown` and Readability) are now inside as well. Until now npm chose their versions again at every update, so a new version of one could have broken updates in the same way. That has not happened to anyone we know of; we found it by trying it.
- **The libraries are the newest versions that npm would have installed**, with one exception as before: `linkedom` stays on 0.18.12. Their licences are in `dist/THIRD_PARTY_LICENSES.txt`.
- **Security fixes in these libraries now reach you with an update of this node**, and `npm audit` in your installation no longer lists them.

---

# v32.22.2 — Updating the node works again

**Release Date:** 2026-12-24

**Update to this version if "Update" ended with "The specified package could not be loaded", or if you have not updated yet.** Nothing else about the node changes.

---

## What was fixed

- **Updating to 32.22.1 inside a running n8n failed** from most versions of the last months. n8n keeps running while it replaces the node, and Node.js still remembered where the previous version kept some of its files. A fresh install worked. The library concerned, `linkedom`, is now part of the package itself, so there is nothing left to look for in the wrong place.

## If the update to 32.22.1 failed

- **The node is still listed:** choose Update again; it now goes to 32.22.2. No restart is needed.
- **The node is gone:** older versions of n8n delete a node whose update fails. Uninstall it if it is still listed, restart n8n to be safe, and install it again.

Our checks now also update the finished package from several older releases inside one running process before anything is published.

---

# v32.22.1 — The node loads again on older Node.js versions

**Release Date:** 2026-12-23

**Update if your n8n runs on Node.js before 20.19, or from 21.0 to 22.11, and this node is missing or fails with `ERR_REQUIRE_ESM`.** On other versions, among them the Node.js 24 that current n8n requires, the node loaded before and still does, so there is no need to update.

---

## What was fixed

- **A fresh install could not be loaded on those Node.js versions.** The package let npm choose a newer version of `linkedom`, the library that reads web pages, and that version needs a package they cannot load. `linkedom` is now pinned to 0.18.12, the last version that works there.
- **Correction:** the 32.20.0 notes said that `linkedom` stays on 0.18.12. That was true for our tests, not for what npm installed for you.

Our checks now install the finished package the way a user does, on Node.js 18, and read a page with it.

---

# v32.22.0 — OR Terms works, a custom date range, page text as Markdown

**Release Date:** 2026-12-23

**Update if you use the OR Terms operator, which failed until now, or read pages that are not in UTF-8 or are plain text files.** The new options do nothing until you set them.

---

## What was fixed

- **OR Terms in Web Search** ended in an error whenever it was filled in in the editor. It works now. The terms are sent as `fastify OR koa`: in a live test DuckDuckGo followed that form and ignored the same terms in brackets. DuckDuckGo does not document this operator, so it may stop working.
- **Pages in older encodings**, such as Windows-1251 or Shift_JIS, came back with `�` in place of their letters and without an error. They are read correctly now.
- **Text files** (plain text, Markdown, CSV, JSON, YAML, XML) were damaged or refused. They are returned as they are. A PDF is still refused.
- **Text in angle brackets** was missing from result titles and descriptions: `impl Future<Output = T>` came back as `impl Future`.
- **News and Video results from the fallback** had no description, and News and Video texts could contain `<b>` tags.
- **Search operators given as one text** (`"site:arxiv.org filetype:pdf"`), as the README showed, sent a meaningless query. Language Code refused most languages.
- **18 regions were missing** from the Region list, among them Turkey, Ukraine, China, Indonesia, Chile, Colombia, South Africa and Thailand.
- **The README's AI Agent setup** left out that the query must be left to the model. Without that the tool has no input.

## What is new

- **A custom date range in Web Search.** Time Period has a new choice, Custom Range, with From Date and To Date (`timeFilter: "custom"`, `dateFrom`, `dateTo`). In a live test with March 2019, both the first and the second page held results of that month. News, Image and Video Search keep their fixed periods.
- **Page text as Markdown.** Output Format (`pageContentFormat`) in Extract Page Content, and beside Fetch Page Content in Web and News Search, keeps headings, lists, tables, code blocks and links with full addresses. The default stays plain text. This adds one dependency, `turndown`.
- **Page metadata for every page, not only for articles.** With Include Page Metadata on, documentation and product pages also give the title, author, dates and site name they declare. New fields: the date of the last change and the language.
- **Instant Answer** returns the facts of the infobox (`infobox`), the kind of thing the answer is about (`entity`) and its own site (`officialWebsite`), each only when DuckDuckGo sends it.

## What you might notice

- A workflow that has OR Terms filled in returns results where it returned an error. If an expression gave the terms as a list, the search ran before; it is now sent without brackets, so its results change.
- A result address with several parameters now has `&` where it could have `&amp;`, so a workflow that compares addresses can see such a result as new.
- Titles and descriptions can hold `<` and `>` where text used to be missing. Escape them if you put them into HTML yourself.
- The text of a plain text file keeps its line breaks and spaces. If you join the pieces of a long one, put nothing between them, not a space.
- When News Search uses its fallback, it can keep a different set of results: the descriptions are checked too, and words such as "the" no longer count as a match.
- With Include Page Metadata on, more pages carry metadata and there are two more fields. An Instant Answer can have up to three more fields.

---

# v32.21.0 — More than ten web results, long pages in pieces, video filters

**Release Date:** 2026-12-22

**Update if you ask Web Search for more than ten results, read pages longer than your text limit, or want to limit videos by age or length.** A Web Search with Maximum Results above 10 now sends more requests than before.

---

## What changed

- **Fixed: Web Search returned about ten results whatever Maximum Results said.** Above 10 it now asks for further result pages, at most five pages, with a pause of one to two seconds before each. In a live test, 25 results for the past week came in two requests with no address twice. Pages have held 10 to 15 results, so 100 is not expected to be reached; a warning on the canvas says when a later page fails or the page limit ends the search.
- **Extract Page Content can read a long page in pieces.** The new option Start Character (`pageContentStart`) begins the text at that character. When the text is cut at your length limit, the output carries `pageContentNextStart` (where to continue) and `pageContentLength`. Each piece downloads the page again. A piece that is not the last ends with `…`, which is not part of the page. A cut no longer splits an emoji into two halves.
- **Video Search has two optional filters:** Time Period (`timeFilter`: past day, week or month) and Duration (`durationFilter`: short, medium 4 to 20 minutes, long over 20). `short` means mostly under 4 minutes: in a live test 7 of 51 videos were between 4 and 20. A value outside the lists is an error before any request; when nothing matches, the output carries `filtersRequested` and a warning. A filtered search that fails reports the failure instead of falling back to unfiltered web links.
- **n8n 3:** this node is not verified by n8n, so set `N8N_UNVERIFIED_PACKAGES_ENABLED=true` before you install or update it there, and before you upgrade n8n from 2.x. The README has the details.
- **Correction:** the 32.20.0 notes said axios 1.21.1; that release asks for `^1.22.0`.

## What you might notice

A Web Search with Maximum Results above 10 returns more results, takes a few seconds longer and sends up to four more requests per item. Those count towards DuckDuckGo's rate limit, so lower the number if you loop over many queries. At 10 or less nothing changes. An Extract Page Content output cut at your length limit has two extra fields. The video filters and Start Character do nothing until you set them.

---

# v32.20.0 — Image Search filters, and errors after the first item

**Release Date:** 2026-12-06

**Update if you want to limit image results by period, size, color, type, layout or license, or if you search several items at once and a wrong value in one item used to fail the whole run.** Nothing changes for a workflow that does not use a filter.

---

## What changed

- **Image Search has six optional filters:** Time Period (Day, Week, Month, Year), Size (Small, Medium, Large, Wallpaper), Color (13 values), Image Type (photo, clipart, gif, transparent, line), Layout (Square, Tall, Wide) and License (Public, Share, ShareCommercially, Modify, ModifyCommercially). They are stored as `timeFilter`, `sizeFilter`, `colorFilter`, `typeFilter`, `layoutFilter` and `licenseFilter`, all empty (any) by default. They combine, so an image has to fit all of them, and the list is shorter than Maximum Results or empty when little fits; then the output item carries `filtersRequested` and a hint says so.
- **Every value was tried against DuckDuckGo before it was added**, because DuckDuckGo does not reject an unknown value, it returns the unfiltered list. Each value changed the result list. For layout, Small, Wallpaper, `gif` and `transparent` the images moved the way the name says; for the colors, periods and licenses only a different list was seen (the node does not check that an image has the color or that a license label is right, so read the license at the source before you reuse an image). `Large` changes the list only a little and `photo` depends on the query. A value outside the lists (from an expression or a tool input) is an error before any request. The details and numbers are in the README and the CHANGELOG.
- **Fixed:** an error in an item after the first (for example a wrong filter or Time Period value that differs per item) used to throw inside the error handler and fail every item. Now only that item becomes an error item, with its input data; its `success`, `error` and `operation` fields describe the failure even when the input item has fields of the same name.
- **Dependencies:** axios 1.22.0 or later (raises its follow-redirects floor for a published CVE; proxy behaviour re-tested, unchanged). linkedom stays on 0.18.12 because 0.18.13 and later need an ESM-only package that Node 18 and early Node 20 cannot load.
- **README:** a section on using a proxy.

## What you might notice

Nothing, until you choose a filter; then fewer results, or none. The old options `size`, `color`, `type`, `layout` and `timePeriod` in saved workflows are still ignored, so no saved workflow starts to filter. Not added: hiding AI-generated images (the one parameter tried changed almost nothing) and video filters.

---

# v32.19.2 — Documentation: two new examples in the README

**Release Date:** 2026-11-04

**No code change. The node behaves exactly as in 32.19.1; there is no need to update unless you want the new README on the npm page.**

---

## What changed

- **Example 10: find the earliest reports of a news story** (`docs/examples/10-news-trace.json`). A form takes a headline or an article link, runs a News Search and a Web Search with page text, and shows one HTML file that groups the pages carrying the same text and names the page with the earliest trustworthy date in each group. No model and no credential: the comparison is plain code. A group means shared wording, not authorship.
- **Example 11: a cited research report that searches again for what is missing** (`docs/examples/11-gap-filling-report.json`). The research report of example 5 with a second round: a sub-question without a kept finding gets one rewritten query and one more search; a finding is kept only when its quote is at least eight words, is in the source text and holds every number of the claim; one site gives at most two sources. The form ends in one HTML file with a preview and a Download button.
- The README table lists both examples. Both need node 32.19.1 or later and n8n 2.18 or later. Files in `docs/examples/` are not part of the npm package: import them from the repository.

---

# v32.19.1 — Security: the page-fetch guard refuses internal names and resolved private addresses

**Release Date:** 2026-10-31

**Security fix. Update if an AI Agent can use this node as a tool, or if search results reach `Fetch Page Content` or `Extract Page Content` on a host that can see an internal network.**

---

## What was wrong

`Extract Page Content` and `Fetch Page Content` (and the page text of the search operations) fetch a URL that can come from a search result, which an AI Agent may follow. A guard refused loopback, private and link-local addresses, but it compared literal addresses and a short list of names only. These URLs were **not** refused:

- `http://localhost./` and `http://foo.localhost./` (a trailing dot);
- single-label names such as `http://n8n:5678/` and `http://redis/` (Docker and local-network service names);
- `http://printer.local/`, `http://metadata.google.internal/` and other names ending in `.internal`, `.lan`, `.localdomain`, `.home.arpa`, `.svc`, `.cluster.local`;
- addresses in reserved ranges (198.18.0.0/15, 192.0.0.0/24, multicast, 240.0.0.0/4, the broadcast address, and for IPv6 multicast, Teredo, 6to4 with a private address, documentation and local-use NAT64);
- any public-looking name that **resolves** to a private address (DNS rebinding), which earlier entries listed as out of scope.

A page that an attacker managed to get into the search results could make the n8n host fetch an internal service and hand its text to the model.

## What changed

- The name and address checks cover all of the above (trailing dots, single labels, internal endings, the reserved ranges, IPv6 zone ids, an unparseable IPv6 literal is blocked, IPv4-translated forms, the Azure WireServer address).
- A name that looks public is checked **when the connection is made**: if it resolves to a private, loopback, link-local or reserved address (any one of the answers), the connection is refused, for the first request and for every redirect hop. The error reads `Refused to connect to a private, loopback or link-local address`.
- Behind a proxy from the environment, a redirect is judged by the address it points to, not by the proxy.

## What you might notice

- A page that you fetched on purpose on a single-label or internal name (for example `http://wiki/` inside your own network) is now refused. **There is no option to allow it.**
- **A proxy configured in the environment** (`HTTP_PROXY`, `HTTPS_PROXY` or `ALL_PROXY`, whatever `NO_PROXY` says): the proxy resolves the target itself, so the check of the resolved address is not made there; the name and literal-address checks and the check of every redirect target still are. Fetches through a proxy on a private address keep working.
- **Hosts whose DNS answers private addresses for public names** (VPN or proxy tools in fake-IP mode, DNS sinkholes, some tailnet setups) will have every fetch refused.
- Nothing else changes: the options, the fields and the search requests to DuckDuckGo are the same. Each page fetch now opens its own connection (no connection reuse).

---

# v32.19.0 — Web Search can be limited to a period

**Release Date:** 2026-10-25

Web Search has a new option, **Time Period**: it asks DuckDuckGo for pages from
the past day, week, month or year. The default is **All Time**, which sends no
limit, so a Web Search that does not use the option behaves exactly as before.

---

## What was missing

Only News Search could be limited to a period. A Web Search for "new models of
the last week" returned pages of any age, and so did an AI agent that used the
node as a tool: the topic dossier of example 9 returned September pages in late
October.

## What is new

- The option **Time Period** in the Web Search options, stored as `timeFilter`:
  `d` (past day), `w` (past week), `m` (past month), `y` (past year), or
  empty for all time. It is sent as `df` in the request. A live check showed
  different result lists for no limit, past day and past week.
- Any other value, from an expression or a tool input, is an error that names
  the value. It is never an unfiltered search that looks filtered.
- The period is part of the cache key, so a cached answer for all time is not
  served to a limited search.

## What you might notice

- **Nothing changes unless you use the option.** An old `timePeriod` that may
  still be stored in a workflow from before 32.5.0 stays ignored (the new option
  has a new name), so no saved workflow starts to filter by itself.
- A limited search can leave out pages that have no date, so the list may be
  shorter, or empty.
- Web Search without the option is not limited, while a News Search without its
  option searches the past week (since 32.18.0). That is intended.

## Example workflows

`docs/examples/` is not part of the npm package. Example 9 (a topic dossier as
one HTML file) now asks for node 32.19.0 or later:

- its research step searches the **past day or week** when the plan asks for
  recent pages (a month, or any time, is not limited, because it would leave too
  few explanatory pages);
- the planner and the research agent are told today's date, and not to put it or
  the year into a query;
- when a limited search finds no pages, the result page names the limit as the
  reason. For a topic such as "the last week" the dossier can therefore end with
  no dossier when too few dated pages are found.

---

# v32.18.1 — Page text keeps neighbouring elements apart

**Release Date:** 2026-10-25

The text that the node extracts from a page (`Include Page Content`) no longer
glues the text of neighbouring elements together. **Check *What you might
notice* below if you compare the text exactly.**

---

## What was wrong

For a page that Readability recognises as an article, the node took the text of
the whole article as one string. That string joins elements with no whitespace
between them: a list of cards came out as `Model update5 days agoSecond item`.
A sentence could then start in the middle of a word, so any comparison of whole
words against the text failed for text that is on the page. The quote check of
example 9 is one such comparison: a live run on a news-card page verified quotes
from one site only and ended with no dossier.

## What changed

The article is turned into text the way the other two extractors already did it:

- the end of a paragraph, heading, list, list item, table, table cell or row, or
  similar block, and `<br>`, are line breaks;
- formatting tags such as `<b>`, `<em>` or `<sup>` are removed without a
  space, so `<b>wor</b>d` stays one word;
- every other tag is a space, which is dropped in front of closing punctuation,
  so `<a>link</a>, then` is `link, then`;
- a `>` inside an attribute value no longer ends the tag early;
- entities are decoded as before;
- a cut at `pageContentMaxLength` also backs off to a line break.

## What you might notice

- `content` of such pages has line breaks between blocks and a space where an
  element ended. The words themselves are the same.
- A cut at `pageContentMaxLength` can land slightly earlier in the text, because
  of the added separators.
- Nothing else changes: the options, the fields and the other two extractors are
  the same.

## Example workflows

`docs/examples/` is not part of the npm package. Example 9 (a topic dossier as
one HTML file) now asks for node 32.18.1 or later, because its quote check
depends on this fix for pages that are built from cards.

---

# v32.18.0 — News Search without a Time Period searches the past week

**Release Date:** 2026-10-24

A News Search that has no `Time Period` option now searches the **past week**,
the default that the option has when it is added. Before, such a search
returned articles of any age. **Check *What you might notice* below if you rely
on News Search.**

---

## What was wrong

The option `Time Period` of News Search has **Past Week** as its default, but an
option of a collection is stored in the workflow only after it has been added.
A News Search saved without it got **all time** from the code, so a search for
"new models in the last week" returned news from April and August. The code
default and the option's default were two different values. Both are the past
week now, and a test pins that they stay equal.

## What you might notice

- A News Search with no `Time Period` set returns articles of the past week
  only: fewer, or different, results than before.
- The notice that fewer results came back than were asked for (`Asked for N and
  returned M`) can appear more often, because a week holds fewer articles.
- AI agents that use the node as a tool and do not pass the option get the past
  week too.
- **To keep the old behaviour**, open the node, add the option **Time Period**
  and choose **All Time**. All Time is stored as the empty value and is still
  all time.
- Web, Image and Video Search are not changed, and neither are News Searches
  that set `Time Period` themselves (examples 3 and 4 set the past day).

## Example workflows

`docs/examples/` is not part of the npm package. Since v32.17.3, example 9 (a
topic dossier as one HTML file) chooses the period of its news search itself:
its planning model says day, week, month or any, and code checks the answer; the
picture check asks the vision model only whether a thumbnail is safe, so the
videos and pictures that the search found are no longer dropped for "not
clearly showing the topic".

---

# v32.17.3 — News and Video search no longer provoke the challenge page

**Release Date:** 2026-10-23

News and Video Search sent their requests without an `Accept-Encoding` header,
so axios sent its own default, and DuckDuckGo answered it with its
bot-detection page. **Nothing in your workflows needs changing; update the node.**

---

## What was wrong

The two requests of News and Video Search (the page that carries the token, and
`news.js` / `v.js`) set a User-Agent and `Accept-Language` but no
`Accept-Encoding`. axios then adds `gzip, compress, deflate, br`. The Web,
Image and fallback requests of the node already sent `gzip, deflate, br`.

Measured on 2026-10-23 from one home connection, same URL and User-Agent:

- with the axios default, DuckDuckGo answered 6 of 9 requests with the
  challenge page (HTTP 202), the node's own first News search included;
- with `gzip, deflate, br`, `gzip, deflate` or `identity`, none of 15 requests was
  challenged, and the node's News (29 results), Video (60) and Image (3)
  searches all returned results.

A challenge also starts the node's one-minute pause, during which every search
is refused locally, so the Image search that followed a News or Video search
was refused too. That is why, on a server that kept meeting it, News, Videos and
Pictures all came back empty at once and looked like a blocked address.

## What changed

The two requests now send `Accept-Encoding: gzip, deflate, br`. A test pins it.

## What you might notice

- News and Video Search that were refused with "DuckDuckGo served a bot-detection
  challenge" should work again. If a search is still refused, the address your
  server sends requests from may really be blocked: see *Bot-detection
  challenge* in the README. The default sometimes passed too (3 of 9), so this
  release removes a cause the node gave itself; it does not promise that
  DuckDuckGo never challenges.
- `autocomplete` and `instantAnswer` still send no `Accept-Encoding`; nothing
  showed that they are challenged, and Extract Page Content talks to the pages
  themselves.

## Example workflows

`docs/examples/` is not part of the npm package. After v32.17.2 it gained
example 8 (find broken links on a web page) and example 9 (a topic dossier as
one HTML file, with a preview, a Download button and a print rule for PDF); see
the README table.

---

# v32.17.2 — A rate limit is reported as one in every search

**Release Date:** 2026-10-19

The `error` field of a failed Web or Image Search now reads like the one of News
and Video Search and like the README, and the example workflows treat text from
web pages as text. **Nothing in the node needs updating.** Check *What you
might notice* below if a workflow reads error texts.

---

## The `error` field says what the README says

The README quoted messages that the result item does not hold. Checked against
the built node with real axios errors, three things differed:

- **HTTP 429 in Web and Image Search** came back as `Error during web search:
  Too many requests. ...`, never as a rate limit, because the node's own text
  for it carried no status for the classifier to read. News and Video Search
  already said `DuckDuckGo rate limit reached. Please wait before making more
  requests.` All four searches now say that. The node's two texts name the
  status (`Too many requests (HTTP 429). ...`).
- **A bot-detection challenge in Web and Image Search** came back as
  `Error during web search: DuckDuckGo returned a bot-detection challenge
  instead of web search results.`, without the advice (the block lasts tens of
  minutes; reduce how often the node runs) that the README quotes. The same
  goes for the local back-off that follows one. Both now carry the node's own
  wording, without the prefix. A News or Video item that meets a challenge
  still carries the back-off text, because its HTML fallback is refused by the
  back-off the challenge just started.
- **The README's Error Behavior and Troubleshooting sections** now list what
  `error` really contains for a challenge, 429, 403 and 400, the VQD and
  parser failures, and where a refused address in Extract Page Content
  (`error`) and in Fetch Page Content (`pageContentError`) appears. Image
  Search's 403 text never reached `error`; it reads `Access denied. ...`, and
  the longer text is in `errorDetails` with Debug Mode on.

## Example workflows

These files are in `docs/examples/` and are not part of the npm package; the
README that npm shows is. Copies already imported into n8n, including the
published template of example 5 (n8n.io/workflows/20413), keep the old
behaviour until they are replaced.

- **Example 5 shows the passages behind a citation.** Under each cited source
  it lists up to four of the passages that were verified in it, with the day
  they were read.
- **Examples 1 and 5 treated text from a page as markup.** In example 5 the
  report's Markdown escaped `<` with a backslash and the converter still
  emitted the tag, so a page title such as `<img src=x onerror=...>` became a
  live element, and a page address containing `)` could end its own link and
  add another. n8n's form completion page renders the report as HTML (read in
  the source of n8n 2.27.3; only a content-security sandbox applies), so the
  Code node was the only protection. Example 1 put a page's title, extract and
  address into its Markdown brief as they were. Both now make page text inert:
  one line, entities for `<` and `>`, escaped brackets, links only for
  http(s) with the characters that end a link encoded. If you imported
  example 1 or 5 earlier, import the file again.
- **Example 6** no longer accepts a year written after a copyright mark or a
  quote with `©` or "all rights reserved", and shows a note when the later
  sentence does not name the same measure as the article. When the model
  proposes several later values for one figure, the one with fewer warnings is
  kept (before, the latest year always won), and the prompt says the year must
  be the one the value refers to. The published template of example 6
  (n8n.io/workflows/20511) keeps the old behaviour too.

## What you might notice

- **Error texts.** A workflow that matched the old text of these items needs
  updating: `Error during web search: Too many requests. Please wait a moment
  before trying again.` and `Error during image search: Too many image search
  requests. ...` (Web and Image Search, HTTP 429) now
  read `DuckDuckGo rate limit reached. Please wait before making more
  requests.`; `Error during web search: DuckDuckGo returned a bot-detection
  challenge instead of web search results.` (and the same for image search)
  and the back-off text with its `Error during ...:` prefix now read as the
  README quotes them. The example workflows match on "challenge",
  "bot-detection", "rate limit" and "access denied", which every one of the new
  texts contains.
- Nothing else about the node changes.

## Checked

660 tests across 30 suites, `eslint` and `tsc` clean. `itemErrors.test.ts`
runs the error each search throws through the function that makes the item's
text, for Web, Image and News Search (5 of its 15 cases fail on 32.17.1).
`exampleReport.test.ts` and `exampleBrief.test.ts` run the Code nodes of
examples 5 and 1 from the JSON against hostile page text; they fail on the
previous files.

The item texts were also read off the built node with real axios errors from a
local server (HTTP 400, 403, 429 and 500, a timeout, a failed lookup, a
challenge page; web, image and news; the script is not in the repository). The
rendered reports and briefs were checked outside the repository with showdown
2.1.0, the converter n8n's Markdown node uses, and an HTML parser, against
dozens of hostile strings (example 1 in four converter configurations). On
2026-10-19 the new example 5 file was accepted by the firewall in front of the
n8n template API (an unauthenticated request got n8n's JSON answer, not the
firewall's HTML page; nothing was uploaded).

**Not checked inside a running n8n:** this version has not been installed on an
n8n instance, and the Code nodes of the examples were run outside n8n.

The CHANGELOG lists every change of this version.

---

# v32.17.1 — An error text is a 403 only when it says so

**Release Date:** 2026-10-17

A small fix in how the node words a failed search, a seventh example workflow,
and corrections to examples 5 and 6. **Nothing needs updating.** Check *What
you might notice* below if a workflow reads error texts.

---

## An error message is a 400, 403 or 429 only when it names that status

When a search failed, the node looked for the bare digits `400`, `403` and
`429` in the error message to choose its wording. A failure that merely
contained those digits got the wrong wording: an OpenSSL error with a thread id
such as `140403288340288`, a longer code such as `14030`, or a port number was
reported as `Access denied. DuckDuckGo may have detected unusual search
patterns.` (or as a rate limit, or as a bad request). A workflow that branches
on that text, the example workflows among them, takes the first of these for a
block by DuckDuckGo.

The digits now count only when the message names them as a status: after
`status`, `status code` or `HTTP`, or before `Forbidden`, `Too Many Requests`
or `Bad Request`. The gaps in those patterns are bounded, because the message
can repeat text a user or a model typed.

Every message that this node and axios write with the status in it (`status
code 403`, `(HTTP 429)`, `403 Forbidden`) is still recognised and gets the same
wording as before. The node's own web and image search texts for 429 (`Too
many requests. ...`) carry no status number; they were not recognised before
and are not now.

## Example workflows

These files are in `docs/examples/` and are not part of the npm package; the
README that npm shows is.

- **A seventh example: find alternatives to a software product**
  (`docs/examples/07-software-alternatives.json`, published in n8n's template
  library as n8n.io/workflows/20738). One Web Search reads the top result
  pages, a model lists the tools each page offers, and code keeps a tool only
  if the sentence the model quoted is on the page, then counts how many
  separate sites list it, without a site's vote for its own tool.
- **Examples 5 and 6** read the source id the model writes more loosely
  (`S1 k3j9x2`, `[S1]` and `Source 1` used to discard every finding from that
  source) and treat the `Access denied` search failure as a block. Copies
  already imported into n8n, including the published templates, keep the old
  behaviour until they are replaced.
- **README:** examples 6 and 7 link to their templates in n8n's library, and
  the link to example 5 uses the number-only n8n.io address, which keeps
  working when n8n changes a title; the row for example 5 says that a quote may
  also come from a search snippet when the page could not be read.

## What you might notice

- **Error texts.** A status written another way - `HTTP error 403`,
  `Error 403`, `Forbidden (403)`, `HTTP/2 403` - is no longer recognised and
  the item's `error` reads `Error during <operation>: <message>`. Neither this
  node nor axios writes those forms, so this matters only if a proxy or a
  different HTTP library puts its own wording in the message.
- Nothing else about the node changes. The two development dependencies that
  were updated (`@typescript-eslint/parser` 8.71.1, `prettier` 3.9.10) are not
  part of the published package.

## Checked

601 tests across 27 suites, `eslint` and `tsc` clean. The tests for this
version cover the texts that are recognised, the ones that are not (13 of the
new cases fail on 32.17.0), the cooldown message that ends in a number of
seconds, and a long run of spaces after a keyword.

A reviewer built the node's real errors with the installed `axios` and
`n8n-workflow` - 400, 403, 429 and 500 for web, image, news and video search,
and the page that holds no search token - and the old and the new function
gave the same wording for every error it built (22 in all; the script is not
in the repository).

**Not checked inside a running n8n:** this version has not been installed on
an n8n instance. The changes to the examples were checked with the same Code
nodes run outside n8n, and example 7 was run live on the maintainer's instance
before it was submitted to n8n.

The CHANGELOG lists every change of this version.

---

# v32.17.0 — Big pages are read, and slow pages are stopped

**Release Date:** 2026-10-06

Extract Page Content and Fetch Page Content (Web and News) get three changes
that were designed together. **If you use the node as an AI Agent tool,
update:** two of them close ways a page could hold or freeze n8n. Check
*What you might notice* below if a workflow reads error texts.

---

## Pages over 2 MB are read

Until now a page over 2 MB returned nothing but `ERR_BAD_RESPONSE`; long
Wikipedia articles are the common case.

- The node now reads the first 2 MB, extracts from that, and sets
  `pageContentTruncated: true`.
- The 2.7 MB Wikipedia article that template 6 could not read now gives its
  text.
- The cut can leave markup unfinished. The node drops what would otherwise be
  read as text: a comment, CDATA or `<script>`, `<style>`, `<noscript>`,
  `<textarea>`, `<iframe>` or similar raw-text element left open, an `<svg>` or
  `<template>` still open, and a tag cut in half. Script content in the legacy
  escaped forms (`<script><!--<script>…`) is not recognised.
- If the first 2 MB hold no readable text, the error says
  `No readable text in the first 2 MB of the page`.

## A slow server can no longer hold a fetch open

The HTTP client's timeout was an idle timer that every byte reset. A server
sending a byte every few hundred milliseconds kept the fetch open
indefinitely, and the search waited on it.

`pageContentTimeout` now covers the whole download - connecting, redirects and
body. When it runs out, the error is `Timed out after Nms`.

## A page built to be slow to parse can no longer freeze n8n

Extraction ran on n8n's main thread, and some HTML is very slow to parse. On
the maintainer's machine:

- 1,000 nested `<div>`s (11 KB) took 5-9 s in Readability;
- 2,000 took two minutes;
- an unclosed `<script>` flood of about 1.6 MB took around a minute in the
  regex fallback.

An AI agent can be steered to such a page.

Extraction now runs in a worker thread, one page at a time.

- It stops after 10 s, separate from `pageContentTimeout`, with
  `Page took too long to process (over 10 s)`.
- It stops when the worker's 512 MB old-generation heap limit is hit, with
  `Page needs too much memory to process`.
- If the worker script cannot be loaded, extraction runs on the main thread as
  before, without the time limit.

## What you might notice

- **Timeouts.** A slow page that used to finish because bytes kept arriving can
  now time out. Raise `pageContentTimeout` if that matters.
- **Error texts.** Other `ERR_BAD_RESPONSE` errors now include their reason
  (`ERR_BAD_RESPONSE: <reason>`) where 32.16.0 gave the bare code. A body in an
  encoding the HTTP client did not decode is refused
  (`Unsupported content encoding: …`) instead of being read as garbage. A
  workflow that matches the exact string `ERR_BAD_RESPONSE` needs updating.
- **Pages that hit the limits.** A page that took more than 10 s or more than
  512 MB to parse now gets an error, where it used to block n8n until done.
  Ordinary pages stay well inside both: the 2.7 MB Wikipedia article and three
  other pages, fetched together, took 2.7 s in all.

## Checked

572 tests across 27 suites. Three of them run the compiled worker, so they need
`npm run build` first; CI builds before it tests. Those three check that:

- 3,000 nested `<div>`s and an 80,000-tag `<script>` flood are stopped at the
  deadline while the main thread keeps running;
- a missing worker script falls back to inline extraction.

Manual checks on the maintainer's machine, with the built package:

- **Local server** (the URL guard bypassed in a scratch script, since it refuses
  local addresses):
  - a body sent a byte at a time, plain and gzip, stopped at a 1.5 s deadline;
  - the server saw the connection close;
  - a 5 MB page returned its start, marked truncated.
- **Real pages:** with Max Content Length set to 40,000, the 2.7 MB Wikipedia
  article returned 40,000 characters - that cap, from the first 2 MB.

**Inside a running n8n**, checked after publishing on the maintainer's
self-hosted instance with 32.17.0 installed from npm. A small workflow ran
Extract Page Content and made no DuckDuckGo request (executions 535236 and
535239):

- the 2.7 MB Wikipedia article returned 39,997 characters with its title,
  `pageContentTruncated: true`;
- a WHO fact sheet returned 9,368 characters, not truncated;
- a missing Wikipedia page gave `HTTP 404`;
- a page of 3,000 nested `<div>`s (33 KB), served by a temporary webhook on
  the same instance, gave `Page took too long to process (over 10 s)`, and
  the run went on to the next page. On the main thread that page takes well
  over a minute to parse, so the result shows extraction ran in the worker
  inside n8n.

The run with the slow page took 12 s from start to finish.

The documentation-only changes in this version - two example workflows and a
README correction - are listed in the CHANGELOG. `docs/` is not part of the
package.

---

# v32.16.0 — News and Video fetch more than one page

**Release Date:** 2026-09-25

Ask News or Video for more results than DuckDuckGo's first page holds, and the
node now fetches further pages. Until now it could not: with DuckDuckGo's
current tokens, every version returned the first page only. Nothing you have built needs adjusting, and a search that
the first page already satisfies costs what it did before — two requests.

---

## What you get

- **More than one page.** Pages are fetched until the node holds as many results
  as you asked for, up to five pages in all. Checked live with this release at
  the node's defaults (Strict, all time): a request for 45 News results was
  answered over three pages, 45 results, none repeated.
- **No repeats.** DuckDuckGo repeats results across its pages — a live second
  page repeated 12 of its 22 — so a result already collected is dropped. Two
  copies that differ only by tracking parameters count as one.
- **The same settings on every page.** Only the page position is taken from
  DuckDuckGo's next-page pointer. Safe Search, region and the time filter always
  come from your node, so a later page cannot arrive under weaker filtering, and
  nothing is ever fetched from a URL DuckDuckGo supplied.
- **A short answer still says why.** If paging stops early — a page fails, or
  the five-page limit is reached — you still get what was collected, and the
  node warns on the canvas with how many it asked for, how many it got and why.
  When DuckDuckGo simply has no more results, it stops without a warning, as
  it always has: nothing went wrong.

Video's first page held 45 or more results in the live check, so Video's later
pages had not been exercised live when this was released. A check made after
the release, with this code, fetched 100 videos over two pages, none repeated.

## How

The node now makes News and Video requests itself, as it already did for Web and
Image search, and no longer uses the duck-duck-scrape library. That library
refuses DuckDuckGo's current tokens when asked for a later page (reported
upstream as
[Snazzah/duck-duck-scrape#149](https://github.com/Snazzah/duck-duck-scrape/issues/149)),
and in our tests DuckDuckGo refused its style of request for later pages anyway. Requests
are now shaped the way DuckDuckGo's own results page makes them, which is what
it serves.

Results keep exactly the shape they had. A test runs the old library's own
mapping on the same answer and requires the output to match, entity decoding
included; that decoding now uses `html-entities`, the package the library used,
as a direct dependency.

## Also

- **A block is recognised where it happens.** If DuckDuckGo answers the News or
  Video request with its bot-detection page, the node starts its local back-off
  at once, and the fallback sends nothing into the block.

## Checked

548 tests across 26 suites, including tests that run a search end to end
through the node with only the network replaced: two requests at default
settings, the second page at DuckDuckGo's own offset and with your settings, and
no fallback request into a block.

---

# v32.15.3 — Safe Search on the fallback path, and why News stops at one page

**Release Date:** 2026-09-24

Two fixes and one clear explanation. Nothing you have built needs adjusting.
**If you rely on Safe Search for News or Video, update.**

---

## Safe Search was not applied on the fallback path

When the primary News or Video search fails, the node falls back to DuckDuckGo's
HTML page. That path sent the Safe Search setting in the wrong parameter — `s`,
which DuckDuckGo's search endpoints use for the result offset — instead of `kp`,
where DuckDuckGo reads it and where Web Search already sent it. So no level was
applied there: Strict, the default, went out as `s=moderate`.

It now sends `kp`: 1 for Strict, -1 for Moderate, -2 for Off. On the fallback
path Strict therefore filters for the first time, so it may return fewer results
there than before. Web and Image search never used this path and were not
affected.

## The Safe Search default is Strict — the README said Moderate

The node's default has been **Strict** on all four search operations since the
first release. The README said Moderate, and the Moderate option described
itself as the default level. The text is corrected. **The default itself is not
changed**: changing it would quietly loosen filtering for everyone who left the
option alone.

## News and Video return one page, and now say why

Asking News or Video for more results than DuckDuckGo's first page holds returns
just that first page, in every case we have been able to test. Until now the
warning explaining it ended in something like `4-1429… is an invalid VQD!`.

The cause: DuckDuckGo's tokens now have one dash, and the duck-duck-scrape
library — 2.2.7, its latest release — checks for two before it will use one. So
every later page is refused before anything is sent. This has been reported
upstream as
[Snazzah/duck-duck-scrape#149](https://github.com/Snazzah/duck-duck-scrape/issues/149).
Requested directly with the library's own headers, later pages were refused by
DuckDuckGo with 403 in every attempt. A request shaped the way DuckDuckGo's own
page asks for the next page did succeed, once — found after the changes below were
made — so a later release may be able to bring the second page back.

- **The warning now says plainly** that only the first page can be fetched, and
  why. In our tests a News page held 26 to 30 results.
- **The answer is cached** like any other, instead of fetching page 1 again on
  every run only to be refused page 2 again. A cache hit repeats the warning.
- **The paging logic was reworked**, but it cannot run until a second page can
  be fetched, and the live test that showed a second page is possible also
  showed it still needs changes: DuckDuckGo steps in fixed pages of 30 whatever
  a page held, and its second page repeated some of the first. That work is for
  the release that brings the second page back.

## Also

- The README gave `maxResults` as 1–50. The search operations accept 1–100;
  50 is the limit for Search Suggestions.

## Checked

537 tests across 25 suites. The tests that exercise each fix through the node —
the Safe Search parameter, the paging warning, the second-page offset, video
de-duplication and the cached warning — were also run against the code without
that fix, and fail there.
Separately, a new contract test checks what the node assumes about the real
duck-duck-scrape library, offline, so a library update that changes it fails the
build instead of reaching users.

---

# v32.15.2 — A short result set now says why

**Release Date:** 2026-09-23

A correctness fix. No new options, and nothing you have built needs adjusting.
The node now warns when it returns fewer results than you asked for because
something failed — not when DuckDuckGo simply had fewer.

---

## What was wrong

**News and Video could return a short list with nothing to say why.** When you
set Maximum Results higher than DuckDuckGo's first page holds, the node fetches
further pages one at a time. If one of those later pages failed — the request threw, or
DuckDuckGo answered without the token needed to continue — the node kept what it
already had and returned it with no error, no log line and nothing on the canvas.
Asking for fifty and getting thirty looked exactly like DuckDuckGo having only
thirty.

That is the shape of the worst bug this node has had. Until 32.12.0,
DuckDuckGo's challenge page returned *empty* results silently. This returned
*partial* results silently.

**The cache could serve a short answer to a bigger request.** None of the four
operations put `maxResults` in the cache key. So a cached ten-result answer was
served to a later request for fifty, and came back short. On News and Video the
cache hit skipped fetching more pages at all. On Web and Image the list had
already been cut to ten before it was stored.

## What changed

- **A short result set says why.** Partial results are still returned, because
  real results beat none. But the node now logs a warning and, on n8n versions
  that support execution hints, shows one on the canvas. It says how many
  results were asked for, how many came back and what stopped it. When
  DuckDuckGo simply has no more results, nothing failed, so nothing is said.
- **A truncated answer is not cached.** Caching it served the shortfall for the
  whole cache lifetime without a request. The failure was usually temporary, so
  it also kept serving the short list after DuckDuckGo had recovered.
- **All four cache keys include `maxResults`.**
- **Video logs a failure of its primary path**, as News already did. Before, when
  the fallback then succeeded, there was no record that the primary path had
  failed at all.
- **The `Maximum Results` tooltip no longer reads as a promise.** It now says
  DuckDuckGo may return fewer.

## What this costs

Two things now send requests that used to be answered from the cache, both
deliberately:

- A request that fails part-way is not cached, so the next run sends its
  requests again. A short answer in the cache stays short for the whole cache
  lifetime.
- The same query with a different Maximum Results is a separate cache entry. It
  used to be served whatever size was cached first.

Nothing else about the number of requests changes.

## Checked

501 tests across 23 suites. The two new test files, covering the shortfall
report and the cache key, were each run against the code *without* the fix, and
both fail there.

---

# v32.15.1 — An IPv6 spelling could get past the page-fetch guard

**Release Date:** 2026-09-17

A security fix. **If you use Extract Page Content or Fetch Page Content, update.**
Nothing else changes, and nothing you have built needs adjusting.

---

## What was wrong

The page-fetching features refuse to fetch loopback, private and link-local
addresses. That guard exists because this node is usable as an AI Agent tool and
the URL it is handed is untrusted input — an agent can be steered by text it
reads, including text arriving inside the search results this node returns.

The guard checked IPv4-mapped IPv6 addresses by looking for the familiar dotted
spelling, `::ffff:127.0.0.1`. But `new URL()` rewrites every IPv6 literal before
the hostname can be read, and the rewritten form is compressed hexadecimal:

```
new URL('http://[::ffff:169.254.169.254]/').hostname   →   '[::ffff:a9fe:a9fe]'
```

So the check was looking for a spelling the URL parser never produces. That
branch had never once matched anything.

In 32.15.0 and earlier the following were accepted:

| Address | 32.15.0 | 32.15.1 |
|---|---|---|
| `http://[::ffff:169.254.169.254]/latest/meta-data/` | **fetched** | refused |
| `http://[::ffff:127.0.0.1]/` | **fetched** | refused |
| `http://[::ffff:10.0.0.5]/` | **fetched** | refused |
| `http://169.254.169.254/` | refused | refused |
| `http://2130706433/` | refused | refused |

The first is the cloud instance-credentials endpoint on AWS, GCP and Azure.

## What is fixed

The guard no longer matches text. It expands an IPv6 literal into its eight
groups and compares numbers, so no spelling of the same address can step around
it:

- **IPv4-mapped** (`::ffff:a.b.c.d`), **IPv4-compatible** (`::a.b.c.d`) and
  **NAT64** (`64:ff9b::a.b.c.d`) are each judged on the IPv4 address they carry.
- **Link-local and unique-local are matched by range** — `fe80::/10` and
  `fc00::/7` — rather than by the start of the text. That also closes `feb0::1`
  and everything else in `fe80::/10` that the old prefix check did not cover.

## Redirects were affected too, and are covered

The guard runs again on every redirect target before the chain is followed, and
a redirect target reaches it through the same URL parser — so it arrived in the
same hex-compressed form and slipped through the same way. A page that answered
`302 → http://[::ffff:169.254.169.254]/` would have been followed. The one fix
covers both paths, and there is now a test for the redirect one.

## What was never affected

Dotted, decimal and hexadecimal IPv4 forms — `169.254.169.254`, `2130706433`,
`0x7f000001` — were all refused before and still are. The URL parser converts
those to a dotted quad before the guard sees them.

A DNS name that resolves to a private address (DNS rebinding) is still out of
scope; the guard does not resolve names, and the module has always said so.

## Why it was not caught

The test for this case passed the string `::ffff:127.0.0.1` straight to the
guard. That is a spelling the URL parser never emits, so the test exercised the
pattern on its own terms rather than on the input the guard actually receives.
The new tests go through a real URL, as the production path does.

16 cases were added for the guard itself — 12 blocked spellings and 3 public
addresses that must stay allowed, plus a malformed literal — and one more for the
redirect path. 493 tests across 22 suites.

---

# v32.15.0 — Errors that say what happened

**Release Date:** 2026-09-12

No new options, and nothing about searching changes. This release is about what
the node tells you when something goes wrong, and where it says it.

---

## A failed search now carries the status code

When DuckDuckGo turned a request away, the node caught the failure and threw a
plain error carrying one sentence. The status code and the response body were
discarded on that line, before anything could show them. A rate-limited run told
you **"Too many requests"** and gave you nothing to check it against — no 429, no
body, nothing to tell it apart from a different failure with a similar message.

Those failures are now `NodeApiError`, the class n8n renders with the HTTP detail
attached. The wording you already know is unchanged; the status code and the
response now travel with it.

| What happened | Before | Now |
|---|---|---|
| DuckDuckGo answered 429 / 5xx / 403 | message only | message **+ status code + response** |
| Timeout, unknown host, refused connection | message only | message only |

The second row is deliberate. A request that never got an answer has no HTTP
context to keep — and routing it through `NodeApiError` anyway would have
replaced the node's own wording with n8n's generic text for those codes, turning
*"Web search request timed out. Please try again."* into *"The connection was
aborted, perhaps the server is offline"*. Those failures use
`NodeOperationError`, which leaves the message alone.

Four places still re-throw the original error untouched, and that is the right
answer in each: two carry a message whose guidance is the whole point of it — a
parser failure, or a bot-challenge explanation — and two are the image-search
retry, which reads the original error's status to decide whether to fetch a
fresh token.

## Debug Mode writes to the n8n log, not the server console

Debug Mode used to print JSON lines to standard output. They landed in the
host's log with no execution attached, so finding the ones belonging to a
particular run meant guessing from timestamps. They now go through n8n's own
logger — errors as errors, warnings as warnings, the rest as debug — so they
arrive with the context n8n already tracks. Turning Debug Mode on and off
behaves exactly as before.

Three diagnostics were deliberately **not** gated by Debug Mode: a news search
failing before the fallback runs, and either fallback failing after it. They stay
always-on, because when the fallback then succeeds no error reaches the workflow
at all and the log is the only place the cause appears.

## Under the hood

`setTimeout` is replaced by n8n's `sleep` helper, `inputs`/`outputs` use
`NodeConnectionTypes.Main`, `package.json` declares
`peerDependencies: { "n8n-workflow": "*" }`, and a `resolutions` field that never
did anything — it is a yarn field, and this project builds with npm — is gone.
Behaviour is unchanged by all four.

Together with the logging change, these take the violations that
`@n8n/scan-community-package` reports against the published package from **57 to
10**. Every one of the ten that remain is a runtime dependency, which is a
separate and much larger piece of work.

## Maintenance

CI steps have timeouts, which they did not before. The release archive is
checked against what npm actually publishes, on every push and again inside the
release itself — a tag can be pushed before CI finishes, and an npm version
cannot be taken back. Dev dependencies updated.

476 tests across 22 suites.

---

# v32.14.0 — Ranking rules

**Release Date:** 2026-09-09

One new option, and nothing else changes.

---

## Ranking Rules

A search engine ranks for everybody. A workflow usually wants something
narrower: only documentation sites, never the content farms that copy them, this
vendor's own pages ahead of the aggregators.

**Options → Ranking Rules**, on Web, News and Video Search. Each rule matches a
**Domain** — subdomains included, so `example.com` also covers
`docs.example.com` — or a **URL Contains** substring such as `/amp/`, and then
**Boosts**, **Downranks** or **Discards** what it matches.

| Match | Value | Effect |
|---|---|---|
| Domain | `arxiv.org` | Boost |
| Domain | `pinterest.com` | Discard |
| URL Contains | `/amp/` | Downrank |

**All of it is local.** No rule causes a request, involves a service or leaves
the process — rules are applied to the list the node has already fetched. No new
dependency, and nothing to configure beyond the rules themselves.

## How it behaves

**Rules are checked in order and the first match wins.** Put specific rules above
broad ones: a *Boost* on `docs.example.com` written above a *Discard* on
`example.com` keeps the documentation and drops the rest of the site. No fixed
precedence between effects could express that, so the order is yours to decide
and the list is sortable.

**Ordering is three buckets, not a score.** Boosted results keep their order
among themselves and move above everything else, downranked ones likewise below,
and anything unmatched stays exactly where DuckDuckGo put it. There is no weight
to tune.

**Rules run before Maximum Results**, not after. That is the reason to do this
in the node rather than in a Filter node afterwards, where discarding two of ten
results leaves you with eight.

How much that buys depends on the operation. **Web Search** fetches everything
the request returned and cuts afterwards, so a discard is backfilled from further
down that list and you still get the number you asked for. **News and Video**
fetch about as many results as you asked for, so there is nothing held back to
backfill with — a discard there can leave you short. Raise **Maximum Results** to
compensate.

`position` is renumbered to match the order you actually receive, on the
operations that carry one.

**A result the rules cannot judge is kept.** One with no URL, or a URL that does
not parse, is never discarded by a rule it had no chance to match.

Rules apply to fallback results too, since which site a result came from does not
depend on which path fetched it. They do not apply to **Image Search**, which has
no ranking option, or to **Return Raw Results**, which by definition returns
DuckDuckGo's response before the node processes it.

## Upgrading

Nothing changes unless you add a rule. With no rules configured the results are
the same objects in the same order as 32.13.0 — the option is inert until used.

```bash
npm install n8n-nodes-duckduckgo-search@32.14.0
```

---

# v32.13.0 — Fewer requests, cleaner URLs, one more silent failure gone

**Release Date:** 2026-09-09

Three changes, all pulling in the same direction: send DuckDuckGo fewer requests,
and never let a block look like an empty result.

---

## Image search now sends one request instead of two

DuckDuckGo will only hand out the token image search needs (a **VQD**) inside a
search page, so every image search fetched that page purely to read the token,
then made the request that actually returns results.

The token is reusable, so the node now keeps it for **up to an hour**, per query
and per client, and skips the page fetch while it holds one. The rate limit that
gets an instance's IP blocked counts *requests*, not searches — so halving them
is the cheapest protection this node has to offer. Previously a token was reused
only between input items of a single execution and thrown away when the execution
ended, which meant a scheduled workflow paid the extra request on every run.

A token DuckDuckGo has since stopped accepting is not an error you will see: a
fresh one is fetched and the request retried once. Nothing is configurable,
nothing is written to disk, and the token lives in memory for the life of the
n8n process.

## A bot-detection block on the image result request is no longer silent

The challenge check ran on the page fetched for the token, but not on the request
that carries the results — and it was skipped altogether when a token was already
held, as pagination does. A block arriving there is HTML where JSON was expected,
which has no results in it, so it parsed to an empty list and returned success.

That is the exact silent failure 32.10.0 was written to end, still alive on one
path. It now reports the block and starts the local back-off like every other
search path. The same applies to a block that arrives as HTTP 403 rather than
202, which was previously reported as a plain token error and, worse, retried.

## Result URLs arrive without advertising click identifiers

`utm_*`, `fbclid`, `gclid`, `msclkid`, `mc_cid` and the rest of that family are
removed from `url` on Web, News and Video results. Deduplicating results across
runs compares URLs, and the same article carrying a different `utm_campaign` each
time compared as a different page. It also keeps tracking strings out of whatever
an AI Agent writes downstream.

The rule is narrow on purpose. The path, the fragment, the order of the surviving
parameters and every unrecognised parameter are left alone; names that sites use
for real — `ref`, `source`, `id` — are never removed; a URL carrying an AWS,
Google Cloud Storage or CloudFront signature is returned whole, since removing
any parameter would invalidate it; and **every byte that survives is the byte
DuckDuckGo returned**, because
the matching segments are cut out of the query rather than the query being
rebuilt. Image results are not touched at all, since a query string on an asset
URL is often a CDN signature.

## Also fixed

The in-memory cache never evicted anything: expiry was only noticed when the same
key was read again, so entries written once and never read back were held for the
life of the process. Writes now sweep out what has expired.

## Upgrading

No configuration changes, and no changes to any field name. Two differences are
worth knowing about before you upgrade:

- **Result URLs are shorter**, since tracking parameters are gone. Anything
  comparing a stored URL against a freshly fetched one will now match more
  often, which is the point, but it is a change in value.
- **An image search that hits a bot-detection block now reports an error** where
  it previously returned success with an empty result list. That is the fix
  described above, and it is the behaviour every other search path already had —
  but a workflow branching on `success` or on an empty list will take a
  different branch than it used to. The example news monitor in `docs/examples/`
  shows the shape to use.

```bash
npm install n8n-nodes-duckduckgo-search@32.13.0
```

---

# v32.12.2 — Signed releases, and example workflows worth importing

**Release Date:** 2026-09-07

No functional changes to the node. Everything here is about how the package reaches you and how
easy it is to start using it.

---

## What changed

**Releases are now published from CI with npm provenance.** Every future version carries a signed
attestation saying which repository, which workflow and which commit produced the tarball. On the
npm page it appears as a **Provenance** section linking back to the build. Publishing by hand from
a laptop proved nothing about where a tarball came from; this does.

**The release archive on GitHub now matches what npm receives.** Every release since v32.7.0
attached a 44-file archive that also contained compiled test files, against the 25 files actually
published. The archive is now packed from the production build.

**The release notes on GitHub are now the notes for that version.** The v32.12.1 release carried
623 lines opening on the v32.12.0 heading, because the whole cumulative history file was attached.

**The three example workflows are now annotated.** Each carries sticky notes explaining what it
does, how to set it up and what to change — visible the moment you paste it onto a canvas.

## Why it matters

For a community node the supply chain is the whole trust story: you install it into an instance
that already holds your credentials. Provenance is what lets you check the package on npm came from
the code you can read on GitHub, rather than taking a maintainer's word for it.

## Upgrading

Nothing to change. The node behaves exactly as it did in 32.12.1.

```bash
npm install n8n-nodes-duckduckgo-search@32.12.2
```

---

# v32.12.1 — Back-off gating for News and Video

**Release Date:** 2026-09-07

A follow-up to 32.12.0, closing two gaps in the bot-detection back-off.

---

## What changed

The back-off now gates the **News and Video primaries** as well. 32.12.0 refused requests during the
back-off on the Web, Image and fallback paths, but News and Video call `duck-duck-scrape` first, so
every execution still sent one request from an IP DuckDuckGo had already blocked — exactly what the
back-off exists to prevent.

A challenge reported by the **fallback** path now reaches you. The News and Video error item was
built from the earlier primary failure, so the bot-challenge message and its countdown were replaced
by a generic error.

## Upgrading

```bash
npm install n8n-nodes-duckduckgo-search@32.12.1
```

---

# v32.12.0 — Automatic back-off after a bot-detection challenge

**Release Date:** 2026-09-07

Completes the rate-limiting work started in 32.10.0. No new operations, no API changes.

---

## What changed

Once DuckDuckGo serves a bot-detection challenge, the node now **refuses further search requests
locally for about a minute** instead of sending them, and tells you how many seconds remain.

## Why

Every request sent during a block is wasted: the block follows your instance's outbound IP, lasts
tens of minutes, and each extra request prolongs it — for everyone sharing that address, which on
n8n Cloud means other tenants.

The window is deliberately much shorter than the block. The node throttles rather than stops:
roughly one probe per minute still goes out, so normal operation resumes within a minute of the
block lifting instead of being sidelined for its full duration.

This also closes the last gap from 32.10.0: a challenge seen by Web Search now holds back the
News/Video fallback too. That path could not previously detect a challenge itself, because its
primary (`duck-duck-scrape`) fails opaquely.

## Compatibility

- No API or output-shape changes. During a back-off you get the same `BOT_CHALLENGE` error type,
  with a message that says the request was not sent and when it will resume.

---

## Validation

- `tsc`, ESLint, `build:prod`, `verify-build`, and **354 tests across 17 suites** pass, including a
  test that a challenge on one path stops the next request on another, and that requests resume once
  the window has passed.

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.12.0
```

---

# v32.11.0 — Search Suggestions (autocomplete)

**Release Date:** 2026-09-06

Adds a seventh operation. Free, no API key, no new dependencies — as always.

---

## Highlights

- **New operation: Search Suggestions.** Give it a partial query and it returns DuckDuckGo's
  autocomplete suggestions — what the search box would offer as you type.
- **`splitIntoItems`** emits one n8n item per suggestion, so the results drop straight into a loop.
- **Region aware** (`kl`), verified live against `us-en` and `de-de`.

## Why this one is worth having

It uses a different, much lighter DuckDuckGo endpoint than search: no VQD token, no cookies, a
response of a few hundred bytes. During the endpoint testing behind 32.10.0 it was **the only
surface never answered with a bot-detection challenge** — so when Web Search is temporarily
rate-limited, this operation generally still works. It pairs naturally with the challenge detection
shipped in 32.10.0.

## Compatibility

- Purely additive. No changes to existing operations or output shapes.

---

## Validation

- `tsc`, ESLint, `build:prod`, `verify-build`, and **344 tests across 16 suites** pass.
- Verified live against the real endpoint in English and German, including region handling and the
  empty-query guard.

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.11.0
```

---

# v32.10.0 — Bot-detection challenges surfaced, SSRF guard, resilient VQD

**Release Date:** 2026-09-06

The most significant correctness and security release since the page-content features. No breaking
API changes; one deliberate behaviour change described below.

---

## Why this matters

If your Web Search sometimes returned **nothing at all** — especially after a few successful runs —
this release explains and fixes it. DuckDuckGo serves a human-verification page to clients it
considers automated, using **HTTP 202**. Because 2xx means success, the node parsed that page, found
no results, and returned an empty list **with no error**. It looked like "DuckDuckGo has no results
for this query" when it actually meant "your IP is temporarily blocked".

## Highlights

- **Bot-detection challenges are now surfaced**, with a named, non-retryable error that says the
  instance's IP is blocked and roughly how long for. Retrying immediately prolongs the block, so the
  node deliberately does not mark it retryable.
- **Security: page fetching refuses private addresses.** Extract Page Content / Fetch Page Content
  no longer retrieve loopback, link-local (cloud metadata) or RFC 1918 addresses, or non-HTTP(S)
  schemes — and every redirect hop is re-checked. This matters because the node runs as an AI Agent
  tool, where the agent chooses the URL and can be steered by injected text.
- **Image search is more robust**: the VQD token is matched in every shape DuckDuckGo has used,
  not just one.
- **The News/Video fallback no longer hides a block** behind "no results".

## Behaviour change

Where a rate-limited search previously returned `[]` with no error, it now **throws**. If a workflow
relied on the empty array, set **On Error → Continue** on the node, or check for the error item.
A genuine empty result set still returns `[]` as before.

## Compatibility

- No breaking API or output-shape changes. New optional `challenged` flag on fallback responses.

---

## Validation

- `tsc`, ESLint, `npm run build:prod`, `verify-build`, and the full suite — **327 tests across 15
  suites** — all pass. Three new pure modules (`challengeDetection`, `urlGuard`, `vqdExtraction`)
  are unit-tested directly, including a regression test that a genuine HTTP 202 no-results page
  still returns an empty list.

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.10.0
```

---

# v32.9.2 — Maintenance (readability 0.6, ESLint flat config, deps)

**Release Date:** 2026-06-25

A maintenance release. No new features and no change to runtime search behaviour.

---

## Highlights

- **`@mozilla/readability` 0.5 → 0.6** — the engine behind Fetch Page Content and the Extract Page Content operation.
- **ESLint flat-config migration** (ESLint 9); the main node file is now linted, which tidied parameter descriptions and input/output declarations.
- **Dev-dependency refresh:** glob 13, n8n-core 2.16.1, prettier 3.8.4, rimraf 6.1.3, ts-jest 29.4.11.

## Compatibility

- No breaking changes; existing workflows are unaffected.

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.9.2
```

---

# v32.9.1 — Maintenance (dependencies & CI)

**Release Date:** 2026-06-24

A small maintenance release. No user-facing feature or behaviour changes.

---

## Highlights

- **Dependencies:** `axios` bumped 1.13.5 → 1.18.1 (bug and security fixes).
- **CI:** GitHub Actions updated — `actions/checkout` 4→7, `actions/setup-node` 4→6, and `softprops/action-gh-release` 2→3, clearing the deprecated Node 20 runner warnings.

## Compatibility

- No breaking changes; no change to the published node's runtime behaviour.

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.9.1
```

---

# v32.9.0 — Page Metadata, Extract-from-URL, and Instant Answers

**Release Date:** 2026-06-24

Three free, no-key, no-new-dependency additions that make the node a fuller research toolkit.

---

## Highlights

- **New operation: Extract Page Content** — give the node any URL and it returns the page's main text (`content`) plus optional metadata. A "read any page" tool for AI Agents, using the same three-tier extractor as search.
- **New operation: Instant Answer** — DuckDuckGo's official free, no-key Instant Answer API: direct answers, Wikipedia-style abstracts, definitions, and related topics.
- **Page metadata for Fetch Page Content** — a new **Include Page Metadata** option adds `pageTitle`, `pageAuthor`, `pagePublished`, `pageExcerpt`, and `pageSiteName` to Web and News results when the page is an article.

---

## Notes

- All three are **free, need no API key, and add no paid or external dependencies** (they reuse axios + the existing extractor and DuckDuckGo's own endpoints).
- 🔒 The Extract Page Content operation fetches a third-party URL directly (like the opt-in Fetch Page Content). Instant Answer and search talk only to DuckDuckGo.

## Compatibility

- No breaking changes. The new operations and fields are additive; existing operations are unchanged.

---

## Validation

- `tsc`, ESLint, full suite (249 tests across 12 suites), `npm run build:prod`, and `verify-build` all pass. Verified live in n8n 2.27.3 (both new operations + metadata, against real pages and the Instant Answer API).

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.9.0
```

---

# v32.8.0 — Page Content Extraction for News Search

**Release Date:** 2026-06-24

Extends the opt-in Fetch Page Content feature (added in 32.7.0 for Web Search) to **News Search**.

---

## Highlights

- **News Search now supports Fetch Page Content** (off by default). When enabled, the node fetches each article's page and extracts its main text into `pageContent`, with the same `pageContentMaxResults` / `pageContentMaxLength` / `pageContentTimeout` controls.
- Uses the same three-tier extractor (Mozilla Readability → linkedom DOM heuristic → regex) and per-result error handling as Web Search. Web and News now share a single enrichment path.

---

## Privacy

- Off by default. When enabled, the node fetches the third-party article pages — the only path that contacts non-DuckDuckGo hosts. Unchanged when off.

## Compatibility

- No breaking changes. The new fields (`pageContent`, `pageContentTruncated`, `pageContentError`) appear on News results only when the option is enabled.

---

## Validation

- `tsc`, ESLint, full suite (242 tests across 11 suites), `npm run build:prod`, and `verify-build` all pass. Verified live in n8n 2.27.3 against real news queries.

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.8.0
```

---

# v32.7.0 — Optional Page Content Extraction (Web Search)

**Release Date:** 2026-06-23

Adds an opt-in way to get the full text of result pages, not just DuckDuckGo's short snippet.

---

## Highlights

- **New Web Search option: Fetch Page Content (off by default).** When enabled, the node fetches the top-N result pages and extracts their main readable text into a `pageContent` field.
- **Three-tier extraction for clean text:** Mozilla Readability (over a linkedom DOM) for article pages; a DOM heuristic that strips menus by link density when Readability finds no article; and a regex heuristic as a last resort.
- **Controls:** `pageContentMaxResults` (default 3), `pageContentMaxLength` (default 2000 chars, 0 = no limit), `pageContentTimeout` (default 8000 ms).
- **Resilient:** per-page failures (403, timeout, non-HTML) are reported via `pageContentError` and never abort the search; truncation is flagged with `pageContentTruncated`.

---

## Privacy

- The feature is **off by default**. When enabled, the node makes HTTP requests to the third-party result sites — the only path that contacts non-DuckDuckGo hosts. With it off, behaviour is unchanged (DuckDuckGo only).

## New dependencies

- `@mozilla/readability` and `linkedom` (both pure JS; loaded only when the feature runs).

---

## Compatibility

- No breaking changes. Existing workflows are unaffected; the new fields appear only when Fetch Page Content is enabled.

---

## Validation

- `tsc`, ESLint, full suite (242 tests across 11 suites), `npm run build:prod`, and `verify-build` all pass.

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.7.0
```

---

# v32.6.0 — Dead Code Removal, Locale Cleanup, and Repo Hardening

**Release Date:** 2026-06-23

An internal cleanup pass: a large amount of dead, never-executed code is removed, locale handling is unified and corrected, and the repository is brought up to a professional standard. No new search capabilities are added.

---

## Highlights

- **~2,200 lines of dead, never-executed code removed** — 8 modules unreachable from the node (including an unused third-party SearchAPI.io client path with a hardcoded `demo-key`), their dead tests, and orphaned dependencies.
- **Locale handling unified and corrected.** The Region dropdowns now use only valid DuckDuckGo region codes; the previous default `en-us` was an invalid code that DuckDuckGo ignored. The default is now `wt-wt` (worldwide).
- **Redundant top-level Locale option removed** — locale is set per operation via the Region option.
- **Correct MIT license detection, a working package entry point, current CI actions, and new repo hygiene** (security policy, Dependabot, issue templates).

---

## Removed

- 8 dead modules: `apiClient`, `multiBackendSearch`, `reliabilityManager`, `searchFilters`, `rateLimiter`, `proxy`, `errorHandler`, `telemetry` (and their dead tests). The removed `apiClient`/`multiBackendSearch` contained an unused SearchAPI.io (third-party) path that never executed.
- Unused dependencies: `https-proxy-agent`, `socks-proxy-agent` (production), `uuid`, `@types/uuid`, `@types/express`, `@types/request-promise-native` (dev), and the `semantic-release` toolchain.
- The redundant top-level **Locale** node option (use the per-operation **Region** option instead).

## Changed

- **Default region is now `wt-wt` (worldwide)** instead of the previously invalid `en-us`.
- `main` now points at `dist/nodes/index.js`, so `require()` of the package resolves correctly.

## Fixed

- Restored canonical MIT license text so the license is detected as MIT (was "Other").

## Tests / CI

- Added unit tests for the `cache` and `processors` modules.
- Bumped GitHub Actions (`checkout` v4, `action-gh-release` v2); added Dependabot, a security policy, and issue templates.

---

## Compatibility

- Workflows continue to load and run. Saved values for the removed top-level `locale` option are silently ignored; the per-operation Region (or the `wt-wt` default) is used.
- The default search region changes from an ignored `en-us` to `wt-wt` (worldwide) when no region is explicitly selected.

---

## Validation

- `tsc`, ESLint, full suite (218 tests across 10 suites), `npm run build:prod`, and `verify-build` all pass.

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.6.0
```

---

# v32.5.2 — News Fallback Quality and Image Source Fix

**Release Date:** 2026-05-18

---

## Highlights

- **News fallback now keeps the user query dominant** instead of using broad hard-coded news-site OR filters
- **News fallback results are now filtered by exact query-token relevance**
- **Short-token false positives are reduced**; `AI` only matches standalone `AI`, not unrelated words like `Taiwan`
- **Image Search now populates the `source` field** with the source page URL
- **Primary News Search failures now emit a diagnostic warning** before fallback

---

## Fixed

- Replaced broken fallback query construction that could return generic BBC/CNN/Reuters results unrelated to the user query
- Added token-level relevance filtering for fallback News results
- Preserved `n8n` as a valid query token for relevance filtering
- Added explicit support for standalone `AI` as a meaningful short token
- Populated Image Search `source` from the direct image result source URL

---

## Compatibility

- No migration required
- News fallback may return fewer results when generic fallback results do not match the user query
- Image Search output now has a more useful `source` value instead of an empty string

---

## Validation

- Targeted tests pass
- Full suite: 257 tests pass
- `npm run build:prod` passes

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.5.2
```

---

# v32.5.1 — Search Result Quality Hotfix

**Release Date:** 2026-05-17

---

## Highlights

- **Sponsored/ad search results are now filtered** from direct Web Search and fallback parsing
- **DuckDuckGo redirect URLs are normalized** to final destination URLs
- **News fallback output no longer emits broken future dates** — `date` is now `null` when no real publication date exists
- **News fallback descriptions are preserved** when fallback body text exists
- **Inert Telemetry UI removed** — the `Enable Telemetry` option was a no-op; it is no longer shown

---

## Fixed

- `duckduckgo.com/y.js` ad redirects removed from Web Search and fallback output
- `bing.com/aclick` ad trackers removed
- `ad_provider`, `ad_type`, `ad_domain` query param URLs removed
- `/l/?uddg=` redirect wrappers decoded safely to final destination URLs
- Decoded redirect targets re-checked for ads so ads cannot hide inside `uddg`
- No double-decode of `uddg` values, preserving percent-encoded URL content
- No more `https:////duckduckgo.com/...` malformed fallback URLs
- News fallback `date` now `null` when no real publication date exists (was a synthetic millisecond timestamp producing year ~58344)
- News fallback `description` now maps from fallback body text (was `null` even when body was available)

---

## Removed

- `Enable Telemetry` UI option removed — telemetry is a no-op and no analytics are sent

---

## Compatibility

- No migration required for normal workflows
- Stale saved `enableTelemetry` values are silently ignored
- Output quality improves by excluding sponsored/tracker URLs
- News fallback `date` may now be `null` instead of an invalid synthetic future date

---

## Validation

- Targeted tests pass
- Full suite: 242 tests pass
- `npm run build:prod` passes

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.5.1
```

---

# v32.5.0 — Accuracy, Trust, and Agent Output Cleanup

**Release Date:** 2026-05-17

This release cleans up a significant amount of inert, misleading, and incorrect node behavior that had accumulated over previous major versions. The result is a smaller, more accurate, and more trustworthy package. No new search capabilities are added; existing search capabilities are now correctly documented and reliably wired.

---

## Highlights

- **No API key or credential required or registered.** The fake `DuckDuckGoApi` credential type has been removed from the node entirely. n8n will not prompt for credentials.
- **No outbound telemetry.** The telemetry path is a confirmed no-op. No query data, result data, or execution metadata is sent anywhere except DuckDuckGo's search endpoints.
- **Cleaner AI Agent-ready output.** Web Search results no longer include duplicate or empty fields. Output field names are now correct and consistent across all four operation types.
- **News and video fallback results are now labeled.** When the primary search path fails and the fallback path is used, every result carries `isFallback: true` and a labeled source field (`syndicate` for news, `publisher` for video).
- **Better image and web error handling.** Image VQD token failures, HTTP 403 blocks, and web HTML parser regressions now produce specific, actionable error messages rather than silently failing or returning fake data.
- **Smaller, cleaner package.** Compiled tests and credential files are excluded from the published tarball. Unused production dependencies removed.

---

## Breaking / Migration Notes

> **Stale saved workflow values for all removed options are silently ignored at runtime. No workflow migration is required unless a workflow was depending on these fields having an effect — they did not.**

### Output field changes

| Field | Change | Action |
|-------|--------|--------|
| `snippet` (Web Search) | **Removed** | Use `description` — identical content |
| `favicon` (Web Search) | **Removed** | Was always an empty string; remove any references |

### Removed UI options

The following options appeared in the node UI but had no effect on search execution and have been removed:

| Option | Reason |
|--------|--------|
| `useApiKey` | DuckDuckGo has no public search API; the credential was never read |
| `searchBackend` | Only the direct HTML backend is used; the selector had no dispatch logic |
| `proxySettings` | Exposed in the UI but never read or applied by the runtime |
| `reliabilitySettings` | Manager was initialised but search calls were never wrapped with retry or circuit-breaker logic |
| Separate `searchFilters` collection | Exposed in UI but never read or applied |
| Web Search `timePeriod` | Date filter parameter was not included in the web search request body |
| Image filter options (`size`, `color`, `type`, `layout`) | `i.js` filter behavior is undocumented; smoke testing showed unreliable and silent results |
| Video filter options (`duration`, `resolution`, `publishedTime`) | Removed along with the inert filter/reliability wiring |

### Credential removed

The `DuckDuckGoApi` credential type is no longer registered. `n8n.credentials` is now an empty array. Existing workflows with `useApiKey: true` are unaffected — no credential lookup was ever performed.

### Output field name corrections

Previous README documentation used incorrect field names. The actual processor output has always used the names in the **Correct name** column. Any workflow already reading these fields correctly is unaffected.

| Operation | Incorrect (old docs) | Correct |
|-----------|---------------------|---------|
| News | `publishedDate` | `date` |
| News | `source` | `syndicate` |
| Video | `thumbnail` | `imageUrl` |
| Video | `publishedDate` | `published` |
| Video | `views` | `viewCount` |
| Video | `source` | `publisher` |
| Image | `thumbnail` | `thumbnailUrl` |

---

## Fixed

- **News/video fallback overwrite bug.** When primary news or video search failed and the fallback succeeded, the fallback result was being overwritten by a subsequent error item in the output array. Fixed: fallback success is no longer clobbered.
- **Duck-duck-scrape generic server error.** The `"A server error occurred!"` string from `duck-duck-scrape` is now caught and re-surfaced with a specific, user-readable message identifying the source.
- **Image VQD-missing no longer returns fake image URLs.** When the VQD token could not be extracted, previous behavior produced a result item with an empty or placeholder `imageUrl`. Now produces a named error: `DuckDuckGo image search token (VQD) could not be extracted. Image search may be temporarily unavailable. Please try again later.`
- **Web parser-failure detection.** `directWebSearch` now distinguishes between a genuine no-results response and a structural parser failure (HTTP 200, large body, zero parseable result blocks). A parser failure now throws a specific named error rather than returning an empty array silently.
- **Image HTTP 403 classification.** An HTTP 403 from the `i.js` image endpoint now produces a specific message: `DuckDuckGo image search returned 403 Forbidden. The search token (VQD) may have expired or the request was blocked. Please try again.`
- **Hardcoded year query mutation removed.** Previous versions appended the current year to some query strings before sending to DuckDuckGo. DuckDuckGo now receives the exact query the user entered.

---

## Added / Improved

- **`isFallback: boolean`** field on all News and Video results. `false` for primary results, `true` for fallback results.
- **`syndicate: "DuckDuckGo Fallback"`** on news fallback results.
- **`publisher: "DuckDuckGo Fallback"`** on video fallback results.
- **`position`** field on Web Search results (1-based rank).
- **Per-execution VQD reuse for image search.** When multiple input items in a single n8n execution share the same image query, the VQD token is reused rather than re-fetched. The VQD map is local to the execution and is not persisted.
- **README fully rewritten** to match actual runtime behavior, with correct output field names, accurate error descriptions, and no false reliability claims.

---

## Package / Dependency Cleanup

- **Compiled tests excluded from npm package.** `dist/nodes/DuckDuckGo/__tests__/` is no longer included in the tarball.
- **`dist/credentials/` excluded.** Credential compilation artifacts are excluded from the tarball and cleaned from the build output.
- **`dist/tsconfig.tsbuildinfo` excluded.**
- **`retry` removed from production dependencies.** Zero production imports; had no effect at runtime.
- **`uuid` moved to devDependencies.** Zero production imports; only used in Jest test mocks.
- **Package description updated** to remove false claims about enterprise reliability, adaptive backoff, circuit breaking, and intelligent rate limiting.
- **Packed size reduced** from ~119 kB to ~45 kB.

---

## Deferred

The following items were evaluated but deliberately deferred to a later release:

- **Image filters** — smoke-tested against the live `i.js` endpoint. The `f` parameter is undocumented; `size=Large` appeared to be silently ignored; invalid values return HTTP 200 with no error. Deferred until reliable behavior can be verified.
- **Web Search date filter (`df`)** — parameter name is known but must be verified against the live HTML endpoint before re-exposing in the UI.
- **Full proxy support** — the old `proxySettings` UI was inert (never applied to HTTP requests). Re-enabling requires a dedicated implementation and security/privacy review.
- **Reliability/circuit-breaker** — the old `reliabilitySettings` UI was inert. Re-enabling requires a design decision about which HTTP calls to wrap and how DuckDuckGo blocking behavior interacts with circuit-breaker state.

---

## Installation

```bash
npm install n8n-nodes-duckduckgo-search@32.5.0
```
