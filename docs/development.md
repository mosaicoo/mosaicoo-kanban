# Development

## Requirements

- Node.js `^22.22.3`, `^24.15.0` or `>=26`, as required by Angular 22. CI uses
  Node.js 24.
- npm 11 or later.

## Setup

```bash
git clone https://github.com/mosaicoo/mosaicoo-kanban.git
cd mosaicoo-kanban
npm ci
```

## Commands

| Command | Description |
|---|---|
| `npm start` | Serves the playground at `http://localhost:4200`. |
| `npm run build` | Builds the library into `dist/kanban`. |
| `npm run build:release` | Builds the library and removes source maps, as published. |
| `npm test` | Runs the library unit tests, including the public API guard-rail. |
| `npm run test:playground` | Runs the playground unit tests. |
| `npm run lint` | Runs ESLint on the TypeScript sources and Angular templates. |
| `npm run e2e` | Runs the Playwright end-to-end tests against the playground. |
| `npm run build:playground` | Builds the playground. |
| `npm run health-gate` | Verifies the built package. Run `npm run build:release` first. |

The TypeScript paths in `tsconfig.json` map the `@mosaicoo/kanban/*` imports to
the library sources. The playground and the unit tests therefore use the
sources directly, without a library build.

## Tests

- **Unit tests** use Vitest through the Angular test builder, with jsdom. They
  sit next to the sources as `*.spec.ts` files. Core tests do not need Angular.
- **End-to-end tests** use Playwright with Chromium. They start the playground
  on port 4316 and drive real mouse and keyboard gestures. Install the browser
  once with `npx playwright install chromium`.
- **Package health gate.** `scripts/health-gate.mjs` checks the package that
  would be published: the `exports` map of the five entry points and the
  styles, the absence of source maps, the presence of the bundles, typings and
  `LICENSE`, the `MIT` license field, a runtime smoke test of the core, the
  match between `MKB_VERSION` and the package version, and an install of the
  tarball in a temporary project.

## Public API guard-rail

`projects/kanban/src/api-surface.spec.ts` lists the runtime exports of every
entry point. Adding, removing or renaming an export makes it fail on purpose.
When the change is intended, update the list in the same commit and consider
its effect on the version number (see [Releasing](releasing.md)). Type-only
exports do not appear at runtime and are not listed.

## Playground

`projects/playground` is a demo application. It loads board templates from
JSON files in `src/app/templates`, persists them in `localStorage`, and
includes the designer. Changes made in one browser tab appear in the other
tabs.

## Code style

ESLint (`eslint.config.js`) checks the TypeScript sources and the Angular
templates, including accessibility rules for templates. Formatting follows
`.prettierrc` and `.editorconfig`. Follow the conventions of the surrounding
code.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on every push to
`main`. It audits the runtime dependencies, runs the linter, builds the
library, runs the unit tests and the package health gate, tests and builds the
playground, and runs the end-to-end tests. Workflows use a read-only token,
and actions are pinned to commit SHAs.
