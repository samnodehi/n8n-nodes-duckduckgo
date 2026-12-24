/**
 * Load the installed package and read a page with it.
 *
 * The tests run against the versions in our lockfile, but a user's npm ignores
 * that file and picks the newest version each range allows. Before the libraries
 * were bundled, that gave a package that could not be loaded on Node 18 or 20.18
 * while every test passed. So CI packs the package, installs the archive in an
 * empty folder and runs this there, on the oldest Node.js that package.json
 * claims:
 *
 *     node scripts/smoke-installed-package.mjs <folder with node_modules>
 *
 * check-in-place-update.mjs uses the same check after an update.
 *
 * `.mjs` for the same reason as check-package-contents.mjs.
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = 'n8n-nodes-duckduckgo-search';

/** `require` must resolve from the folder that has the package in its node_modules. */
export async function checkPackage(require) {
  const { DuckDuckGo } = require(`${root}/dist/nodes/DuckDuckGo/DuckDuckGo.node.js`);
  assert.strictEqual(new DuckDuckGo().description.name, 'duckDuckGo');

  const { runExtraction } = require(`${root}/dist/nodes/DuckDuckGo/pageContent.js`);
  const text = 'A paragraph that is long enough for the page to be read as an article about one topic. '.repeat(5);
  const html = `<html><head><title>T</title></head><body><article><h2>Part</h2><p>${text}</p><p>${text}</p><ul><li>one</li></ul></article></body></html>`;

  for (const [format, expected] of [['text', 'Part'], ['markdown', '## Part']]) {
    const { content, error } = await runExtraction(html, 0, { format, url: 'https://example.com/' });
    assert.strictEqual(error, undefined);
    assert.ok(content.includes(expected) && content.includes('A paragraph'), `unexpected ${format}: ${content.slice(0, 200)}`);
  }
  return require(`${root}/package.json`).version;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const version = await checkPackage(createRequire(path.resolve(process.argv[2] ?? '.', 'index.js')));
  console.log(`Installed package OK — ${root}@${version} on Node ${process.version}`);
}
