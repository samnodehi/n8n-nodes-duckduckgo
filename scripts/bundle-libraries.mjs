/**
 * Put linkedom inside the package. Runs after tsc, as part of `npm run build`.
 *
 * n8n updates a community node while it is running: it replaces the package
 * folder and clears the module cache. Node.js also remembers every package.json
 * it has read, for as long as the process lives, and that memory cannot be
 * cleared. When a library, or one several levels below it, sits in another
 * place than in the version it replaces, Node.js follows the remembered
 * package.json to a file that is gone, and n8n reports "The specified package
 * could not be loaded". That happened to every update to 32.22.1 from an
 * install that had linkedom 0.18.13 or later, whose tree is laid out
 * differently.
 *
 * So a library listed below becomes one file in dist/vendor, and the compiled
 * code asks for that file by its path. It is a development dependency with an
 * exact version: a new version of it reaches users only with a release.
 *
 * `.mjs` for the same reason as check-package-contents.mjs.
 */

import fs from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const LIBRARIES = { linkedom: 'linkedom.js' };

/** Required inside a try block by linkedom, which works without it. */
const OPTIONAL = ['canvas'];

/** Packages that name their licence in package.json but ship no text of it. */
const LICENCE_TEXTS = {
  // https://github.com/fb55/boolbase/blob/master/LICENSE
  boolbase: `Copyright (c) 2014-2015, Felix Boehm <me@feedic.com>

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.`,
};

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = path.join(root, 'dist');
const vendor = path.join(dist, 'vendor');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const fail = (message) => {
  throw new Error(`Bundling the libraries failed: ${message}`);
};

const isBuiltin = (name) => name.startsWith('node:') || builtinModules.includes(name);

/** What the compiled code may ask for by name. */
const PROVIDED = [...Object.keys(manifest.dependencies), ...Object.keys(manifest.peerDependencies)];

for (const name of Object.keys(LIBRARIES)) {
  if (PROVIDED.includes(name)) fail(`${name} is bundled, so it must not be in "dependencies" as well`);
  if (!/^\d+\.\d+\.\d+$/.test(manifest.devDependencies[name] ?? '')) {
    fail(`${name} must be in devDependencies with an exact version, because that version is what users get.`);
  }
}

fs.rmSync(vendor, { recursive: true, force: true });

/** Folders of the packages that ended up in a bundle. */
const packages = new Set();

for (const [name, file] of Object.entries(LIBRARIES)) {
  const { metafile } = await build({
    absWorkingDir: root,
    stdin: { contents: `module.exports = require(${JSON.stringify(name)});`, resolveDir: root },
    outfile: path.join(vendor, file),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    external: OPTIONAL,
    metafile: true,
    logLevel: 'warning',
  });

  for (const { imports } of Object.values(metafile.outputs)) {
    for (const { path: imported } of imports) {
      if (!isBuiltin(imported) && !OPTIONAL.includes(imported)) {
        fail(`the bundle of ${name} still asks for "${imported}"`);
      }
    }
  }
  for (const input of Object.keys(metafile.inputs)) {
    const folder = /^(?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/]+/.exec(input);
    if (folder) packages.add(folder[0]);
  }
}

const compiled = fs
  .readdirSync(dist, { recursive: true })
  .map((file) => path.join(dist, file))
  .filter((file) => file.endsWith('.js') && !file.startsWith(vendor) && !file.includes('__tests__'));

for (const file of compiled) {
  const source = fs.readFileSync(file, 'utf8');
  const rewritten = source.replace(/\brequire\((["'])([^"']+)\1\)/g, (call, quote, name) => {
    if (LIBRARIES[name]) {
      const target = path.relative(path.dirname(file), path.join(vendor, LIBRARIES[name]));
      return `require(${quote}${target.split(path.sep).join('/')}${quote})`;
    }
    if (name.startsWith('.')) {
      const target = path.resolve(path.dirname(file), name);
      if (!['', '.js', '.json', '/index.js'].some((end) => fs.statSync(target + end, { throwIfNoEntry: false })?.isFile())) {
        fail(`${path.relative(root, file)} asks for "${name}", which is not there. Delete dist and build again.`);
      }
      return call;
    }
    if (!PROVIDED.includes(name) && !isBuiltin(name)) {
      fail(`${path.relative(root, file)} asks for "${name}", which the published package does not bring along`);
    }
    return call;
  });
  if (rewritten !== source) fs.writeFileSync(file, rewritten);
}

const notices = [...packages]
  .map((folder) => {
    const { name, version, license } = JSON.parse(fs.readFileSync(path.join(root, folder, 'package.json'), 'utf8'));
    const texts = fs
      .readdirSync(path.join(root, folder))
      .filter((file) => /^(licen[cs]e|notice|copying)/i.test(file))
      .map((file) => fs.readFileSync(path.join(root, folder, file), 'utf8').trim());
    const text = texts.join('\n\n') || LICENCE_TEXTS[name];
    if (!text) fail(`${name}@${version} has no licence text`);
    return { title: `${name}@${version} (${license})`, text };
  })
  .sort((a, b) => (a.title < b.title ? -1 : 1));

const rule = '-'.repeat(80);
fs.writeFileSync(
  path.join(dist, 'THIRD_PARTY_LICENSES.txt'),
  `The files in dist/vendor contain these packages:\n\n${notices.map((n) => `  ${n.title}`).join('\n')}\n` +
    notices.map((n) => `\n${rule}\n${n.title}\n${rule}\n\n${n.text}\n`).join(''),
);

console.log(`Bundled ${Object.keys(LIBRARIES).length} libraries (${notices.length} packages) into dist/vendor`);
