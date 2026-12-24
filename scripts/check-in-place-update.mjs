/**
 * Update the package inside one Node.js process, the way a running n8n does.
 *
 * n8n replaces the package folder and clears the module cache, but Node.js
 * keeps every package.json it has read. A release can therefore install and
 * load well and still fail as an update: 32.22.1 did, from every install that
 * had linkedom 0.18.13 or later. A fresh install cannot show that, so this
 * loads an older release, swaps the folder and loads the new one:
 *
 *     node scripts/check-in-place-update.mjs <packed .tgz>
 *
 * The npm steps are those of n8n's community-packages.service.ts. The older
 * releases are installed as npm resolved them at the time (`--before`),
 * because the layout of their folders is what matters. Needs Node.js 20.19 or
 * later: some of them hold linkedom 0.18.13 or later, which cannot be loaded
 * before it.
 *
 * All libraries are bundled (bundle-libraries.mjs), so nothing beside the node
 * can move. This guards that, and whatever else a running n8n remembers.
 */

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { checkPackage } from './smoke-installed-package.mjs';

const NAME = 'n8n-nodes-duckduckgo-search';
const script = fileURLToPath(import.meta.url);

/** Releases with a different set or layout of libraries, and the newest one on npm. */
const INSTALLED = [
  { version: '32.4.2', before: '2026-02-14' }, // duck-duck-scrape, no page text
  { version: '32.9.2', before: '2026-06-26' }, // linkedom 0.18.12
  { version: '32.19.2', before: '2026-11-05' }, // linkedom 0.18.15
  { version: '32.22.0', before: '2026-12-24' }, // the same, with turndown
  { version: '32.22.1', before: '2026-12-24' }, // linkedom 0.18.12 again
  { version: '32.22.2', before: '2026-12-25' }, // linkedom bundled, the others not
  { version: 'latest' },
];

const run = promisify(execFile);
const npm = (args, cwd) => run('npm', args, { cwd, shell: process.platform === 'win32', maxBuffer: 1 << 24 });

/** The replay itself, in a process of its own: `from` and `to` are package folders. */
async function replay(from, to) {
  // Outside the repository, or its node_modules would stand in for a missing library.
  const host = fs.mkdtempSync(path.join(os.tmpdir(), 'n8n-update-'));
  try {
    const folder = path.join(host, 'node_modules', NAME);
    fs.mkdirSync(path.dirname(folder));
    fs.symlinkSync(
      fileURLToPath(new URL('../node_modules/n8n-workflow', import.meta.url)),
      path.join(host, 'node_modules', 'n8n-workflow'),
      'junction',
    );
    const require = createRequire(path.join(host, 'index.js'));

    fs.cpSync(from, folder, { recursive: true });
    const { DuckDuckGo } = require(`${NAME}/dist/nodes/DuckDuckGo/DuckDuckGo.node.js`);
    new DuckDuckGo();

    fs.rmSync(folder, { recursive: true });
    fs.cpSync(to, folder, { recursive: true });
    const loadedFrom = fs.realpathSync(folder);
    for (const file of Object.keys(require.cache)) {
      if (file.startsWith(folder) || file.startsWith(loadedFrom)) delete require.cache[file];
    }
    await checkPackage(require);
  } finally {
    fs.rmSync(host, { recursive: true, force: true });
  }
}

/** Install like n8n: unpack, drop what n8n drops, then a shallow `npm install` in the folder. */
async function install(work, tarball, before) {
  const folder = fs.mkdtempSync(path.join(work, 'package-'));
  fs.copyFileSync(tarball, path.join(folder, 'package.tgz'));
  await run('tar', ['-xzf', 'package.tgz', '--strip-components=1'], { cwd: folder });
  fs.rmSync(path.join(folder, 'package.tgz'));

  const manifestFile = path.join(folder, 'package.json');
  const { devDependencies, peerDependencies, optionalDependencies, ...manifest } = JSON.parse(
    fs.readFileSync(manifestFile, 'utf8'),
  );
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  await npm(
    [
      'install',
      '--audit=false',
      '--fund=false',
      '--bin-links=false',
      '--install-strategy=shallow',
      '--ignore-scripts=true',
      '--package-lock=false',
      ...(before ? [`--before=${before}`] : []),
    ],
    folder,
  );
  return { folder, version: manifest.version };
}

async function main(tarball) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'update-check-'));
  try {
    const target = await install(work, tarball);
    let failed = 0;
    for (const { version, before } of INSTALLED) {
      const { stdout } = await npm(['pack', `${NAME}@${version}`, '--quiet'], work);
      const old = await install(work, path.join(work, stdout.trim()), before);
      const title = `${old.version} -> ${target.version} on Node ${process.version}`;
      try {
        await run(process.execPath, [script, '--replay', old.folder, target.folder]);
        console.log(`Update OK - ${title}`);
      } catch (error) {
        failed += 1;
        console.error(`Update FAILED - ${title}\n${error.stderr || error}`);
      }
    }
    if (failed > 0) process.exitCode = 1;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

const [first, ...rest] = process.argv.slice(2);
if (first === '--replay') await replay(...rest);
else if (first) await main(first);
else throw new Error('Usage: node scripts/check-in-place-update.mjs <packed .tgz>');
