# Releasing

Publishing runs in CI so every release carries **npm provenance** — a signed
attestation that the tarball was built from this repository, by this workflow,
at a specific commit. It also removes the manual `npm login` step, whose token
expired between sessions often enough to be a nuisance.

## One-time setup

**One step, and no token anywhere.** Register the trusted publisher on npmjs.com:
package page → **Settings** → **Trusted publisher** → GitHub Actions, and enter:

- Organization / user: `samnodehi`
- Repository: `n8n-nodes-duckduckgo`
- Workflow filename: `release.yml`

That is the whole setup. From then on the workflow authenticates over OIDC with a
short-lived credential minted per run, so there is no `NPM_TOKEN` secret to
create, scope, rotate or leak — and nothing to expire between releases.

Two requirements make it work, both already in `release.yml`:

- **`id-token: write`** in the job permissions, which lets GitHub mint the OIDC
  token npm verifies.
- **npm 11.5.1 or later.** Node 22 still bundles npm 10, which only knows how to
  authenticate with a token, so the workflow installs a newer npm before
  publishing.

## Cutting a release

1. Land everything on `main` and make sure CI is green.
2. Bump the version and write the notes:
   - `package.json` version
   - `package-lock.json`, via `npm install --package-lock-only` — it carries the
     version twice, and the release refuses to publish while it is stale
   - a new section at the top of `CHANGELOG.md`
   - a new section at the top of `RELEASE_NOTES.md`, headed exactly
     `# vX.Y.Z — short summary`. That section becomes the GitHub release body,
     and the release fails if there is no section for the tag.
3. Merge that to `main`.
4. Tag and push:

   ```bash
   git tag -a vX.Y.Z -m "Release vX.Y.Z - short summary"
   git push origin vX.Y.Z
   ```

The tag push triggers `release.yml`, which installs, checks that the tag matches
`package.json` and `package-lock.json`, runs the production build, publishes to
npm **with provenance**, then packs and attaches the release asset with the
notes for that version.

What that order buys, and what it refuses:

- **Publish runs before the GitHub release is created**, so a failed publish
  cannot leave a release advertising a version that never reached npm.
- **The release body is this version's section of `RELEASE_NOTES.md`**, not the
  whole file. That file is a cumulative history, and attaching all of it gave
  v32.12.1 a 623-line body opening on the v32.12.0 heading.
- **The asset is packed after the production build**, so what is attached to the
  release is the same set of files that was published. Packing after a plain
  `npm run build` produced a 44-file tarball carrying compiled tests and
  `tsbuildinfo`, against the 25 files npm actually publishes.

  This is now checked rather than left to be noticed. `npm run check-package`
  builds and then asserts that nothing outside `dist/` ships except the three
  files npm always includes, that no compiled test, source map or TypeScript
  file is present, and that the node entry point and icon are. CI runs it on
  every push, and **the release workflow runs it again after its own build and
  before publishing** — a tag can be pushed before CI finishes, or at a commit
  whose CI failed, and an npm version cannot be taken back.
- **An update inside a running n8n is tried before publishing.** n8n replaces
  the package folder without a restart, and Node.js remembers every
  `package.json` it has read, so a release can install well and still fail as an
  update, as 32.22.1 did. `scripts/check-in-place-update.mjs` loads several
  older releases, installed as npm resolved them at the time, and the newest one
  on npm; it swaps in the packed archive in the same process and reads a page.
  CI runs it on every push and the release workflow runs it before `npm publish`.
- **Every library ships inside the package**, as one file each in
  `dist/vendor`, written by `scripts/bundle-libraries.mjs` during `npm run
  build`. The package has no `dependencies`, so npm installs none beside it
  and no library can move between two versions. The check above cannot replace
  this: npm resolved the libraries again at every user's update, so a new
  version of one could break updates to a release that had passed.

  npm does not update them for users: **a fix in one of them, or in a library
  under it, needs a release of this package.** axios, `follow-redirects` and
  `form-data` had several advisories in 2026. The last two sit under axios and
  are named in `devDependencies` only so that the bundle gets the version we
  choose and Dependabot proposes new ones, each in a pull request of its own as
  for the five libraries. Other packages under them get no such proposal, so
  before a release run `npm audit` and read what it says about the packages that
  `dist/THIRD_PARTY_LICENSES.txt` lists. `npm audit --omit=dev` finds nothing,
  because they all count as development dependencies here.

  A new library goes into `LIBRARIES` in the script and into `devDependencies`
  with an exact version; the build fails otherwise.

  `overrides` in `package.json` lifts `domutils` to 4.1 or later under
  linkedom, because linkedom's `htmlparser2` 10 still asks for version 3, which
  has open advisories. It is written for `htmlparser2`, not for linkedom: npm 10,
  which CI uses, does not apply it to linkedom's shared copy, and `npm ci` then
  fails although npm 11 accepts it. Remove it once linkedom uses `htmlparser2`
  12. When an update of linkedom brings another package that ships only ES
  modules, add its name to `transformIgnorePatterns` in `jest.config.js`.
- **Publishing is skipped when the version already exists on npm**, so a rerun
  after a failure later in the job can still reach the release step. npm refuses
  to republish a version, which would otherwise make every rerun fail.

  Existence alone is not treated as proof that the rerun is harmless: the
  version could have been published by hand, or from a different commit. The
  workflow reads the published version's provenance attestation and compares the
  commit it records with the one being released. If they match, the skip is
  silent. If they do not, the job still creates the GitHub release — that is the
  manual-publish fallback below — but it logs a warning and appends a note to the
  release body saying the attached archive was not the published one.

- **The tag must be a version npm will publish verbatim**, and nothing derived
  from it is interpolated into a shell script. A tag name is attacker-controllable
  text and git accepts refs like `v$(cmd)`, so the version is validated and then
  passed to later steps through the environment.

  The validation also rejects versions npm would silently rewrite: npm cleans the
  manifest version before publishing, so `v33.0.0+build-1` would reach the
  registry as `33.0.0` while the tag and the release asset still claimed the
  build metadata. Leading-zero components are rejected for the same reason, in
  the version core (`v01.2.3`) and in numeric prerelease identifiers alike —
  `v33.0.0-01` reaches npm as `33.0.0-1`. Tag exactly what will be published.
- **The tagged commit must be on `main`.** A tag can be pushed at any commit,
  including one that never passed review; publishing from it would bypass branch
  protection, and an npm version cannot be withdrawn once published.

### Prereleases

A tag like `v33.0.0-beta.1` is published under the `next` dist-tag and marked as
a prerelease on GitHub. Without that, an ordinary `npm install` would start
serving the prerelease, because npm defaults to `latest`.

Build metadata is not accepted at all, so the hyphen test is unambiguous.

### Which release owns `latest`

A stable release takes `latest` only if it is newer than the version `latest`
already points at; an older one is published under `previous` instead. Two tags
pushed close together would otherwise leave whichever job finished last in charge
of what every unqualified `npm install` receives. The workflow also runs under a
single concurrency group, so releases queue rather than overlap.

## Verifying a release

```bash
npm view n8n-nodes-duckduckgo-search version
```

On the npm package page the version should show a **Provenance** section linking
back to the workflow run and commit.

## If the publish step fails

- **`E404` on `PUT`** — npm returns 404 rather than 401 for an unauthorised
  publish, so it almost never means the package or version is wrong. Check the
  trusted publisher entry first: the workflow filename there must be exactly
  `release.yml`, and the repository must match.
- **`ENEEDAUTH`, or npm asking for a token** — the npm running the publish is
  older than 11.5.1 and does not speak OIDC. Look at the version printed by the
  "Use an npm that can publish over OIDC" step.
- **Provenance rejected** — check that `id-token: write` is still present in the
  workflow permissions.
- The tag is already pushed at that point. Fix the cause and re-run the workflow
  from the Actions tab rather than retagging.

## Manual publish (fallback)

Only if CI is unavailable:

```powershell
npm.cmd login
npm.cmd publish
```

Use `npm.cmd`, not `npm` — PowerShell's execution policy blocks the `npm.ps1`
shim on this machine. A manual publish produces **no provenance attestation**.
