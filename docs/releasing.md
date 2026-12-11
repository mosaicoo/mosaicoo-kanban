# Releasing

Releases are made by maintainers. This page describes the versioning policy
and the release procedure.

## Versioning policy

The package follows [Semantic Versioning](https://semver.org/). While the
version is `0.x`:

- a **minor** release (`0.5.0`) may contain breaking changes, including a new
  Angular major in the peer dependency ranges;
- a **patch** release (`0.4.2`) contains only fixes and compatible changes.

The public API is what the entry points export, as listed in the
[API reference](api.md) and frozen by the public API guard-rail. The `mkb-*`
CSS classes of card blocks and the `--mkb-*` tokens are part of it.

Each release supports one Angular major. When the main branch moves to a new
Angular major, the previous line continues on a maintenance branch (see below).

## Commits and changelog

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).
`standard-version` generates the changelog from them. The sections are
configured in `.versionrc.js`:

| Commit type | Changelog section |
|---|---|
| `feat` | Features |
| `fix` | Bug Fixes |
| `perf` | Performance |
| `refactor` | Refactoring |
| `docs`, `test`, `chore` and other types | not listed |

A `!` after the type, or a `BREAKING CHANGE:` footer, adds the change to the
Breaking Changes section. The maintainer chooses the version number explicitly
when releasing, following the policy above.

`CHANGELOG.md` is generated. Do not edit released entries by hand.

## Release procedure

1. Make sure CI is green on `main`.
2. Preview the release:

   ```bash
   npm run release:dry
   ```

3. Create the release commit and tag. Pass the version explicitly:

   ```bash
   npx standard-version --release-as 0.4.2
   ```

   This updates `projects/kanban/package.json`, the `MKB_VERSION` constant
   and `CHANGELOG.md`, commits them and creates the tag `v0.4.2`.

4. Push the commit, then push the tag by name:

   ```bash
   git push origin main
   git push origin v0.4.2
   ```

Two details matter here:

- Use `npx standard-version --release-as X.Y.Z`. With
  `npm run release -- --release-as X.Y.Z`, npm drops the flag and an
  automatic version is used instead.
- Push the tag by name, never with `git push --follow-tags`. Older annotated
  tags are ancestors of `main` and would be pushed again, which starts a
  release of a version that already exists.

## Publication

Pushing a `v*.*.*` tag starts `.github/workflows/release.yml`. Its publish
job runs in the `npm-release` environment, which requires a maintainer's
approval before it starts. After approval, the job installs the dependencies,
runs the linter, builds the library with `build:release`, runs the unit tests,
the end-to-end tests and the package health gate, and publishes `dist/kanban`
to npm. A second job then creates the GitHub release, with the changelog
section of the version as release notes.

Publishing uses npm Trusted Publishing with GitHub OIDC. The repository holds
no npm token. On npm, the package `@mosaicoo/kanban` has a trusted publisher
configured for the repository `mosaicoo/mosaicoo-kanban` and the workflow
`release.yml`. npm 11.5.1 or later is required for OIDC, so the workflow
installs npm 11 before publishing. npm attaches provenance to packages
published this way from a public repository.

The published package contains compiled code only: the FESM bundles, the
typings, the styles, `README.md` and `LICENSE`. Source maps are removed, and
the bundles are not minified.

## Maintenance lines

When `main` moves to a new Angular major, a branch named
`release/<major>.<minor>.x` is created from the last tag of the previous line.
For example, `release/0.3.x` carries the Angular 21 line.

On a maintenance branch, `projects/kanban/package.json` sets
`publishConfig.tag`, for example `angular-21`. Versions released from that
branch are published under that dist-tag and do not replace `latest`, which
belongs to `main`. Release from a maintenance branch the same way, pushing that
branch and its tag. Once a version has been released from the branch, users
can install the line with:

```bash
npm install @mosaicoo/kanban@angular-21
```

## Playground on GitHub Pages

`.github/workflows/pages.yml` builds the playground with the base href
`/mosaicoo-kanban/` on every push to `main` and deploys it to GitHub Pages.
It requires GitHub Pages to be enabled with GitHub Actions as the source.
