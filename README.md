# mosaicoo-kanban

[![CI](https://github.com/mosaicoo/mosaicoo-kanban/actions/workflows/ci.yml/badge.svg)](https://github.com/mosaicoo/mosaicoo-kanban/actions/workflows/ci.yml)

> Flexible board engine and Angular UI for Kanban-style visual organization —
> configurable columns, swimlanes and dynamic grouping, powered by a headless,
> zero-dependency core. Product of the [Mosaicoo](https://github.com/mosaicoo)
> ecosystem, independent by design.

**Status: pre-release (0.x) — professional drag & drop across 4 levels
(columns · lanes · cards · card items) with configurable spacing tokens.**
Architecture and phased roadmap (pt-BR): [docs/01-arquitetura.md](docs/01-arquitetura.md);
drag-and-drop design in [docs/02-drag-drop.md](docs/02-drag-drop.md).

## Packages & layout

| Path | What it is |
|---|---|
| `projects/kanban` | The `@mosaicoo/kanban` library — entry points `core` (headless, pure TS, zero deps), `ui` (Angular components), `adapters` (persistence contracts), `designer` (opt-in visual board designer, requires Angular Material) + `styles/kanban-tokens.css` (default theme) |
| `projects/playground` | Demo app / product showcase (basic → advanced examples, domain templates as JSON) |
| `docs/` | Living documentation (pt-BR) |

## Development

Requires **Node.js 24** (Angular 22 needs `^22.22.3 || ^24.15.0`; CI runs 24).

```bash
npm ci
npm run build              # builds the library (dist/kanban)
npm test                   # library tests (public API guard-rail included)
npm start                  # serves the playground
npm run build:playground   # builds the demo app
```

The public API surface is frozen by `projects/kanban/src/api-surface.spec.ts`:
any change to the exports must update that snapshot deliberately, in the same
commit.

## Key architectural rules

- The **core is headless** and has **zero dependencies** — no Angular, DOM or
  RxJS. The UI consumes only the core's public API.
- The **board config is 100% serializable (JSON)** — host apps can edit it in
  a configuration screen and persist it in a database; custom code plugs in
  via a named registry.
- **Domains are data**: classic Kanban, port lineup and real-estate pipeline
  live as JSON templates in the playground, never as code in the core.
- **Theming via `--mkb-*` design tokens** with a fallback chain to the
  Mosaicoo Design System tokens — automatic theme inheritance when embedded,
  self-sufficient defaults elsewhere.
- **No global state** — multiple board instances never share anything.

Full rationale, trade-offs and roadmap: [docs/01-arquitetura.md](docs/01-arquitetura.md).
Drag-and-drop design: [docs/02-drag-drop.md](docs/02-drag-drop.md).
Release / npm / Pages / plugin: [docs/03-publicacao.md](docs/03-publicacao.md).
Board Designer (opt-in entry point): [docs/04-designer.md](docs/04-designer.md).

## Board Designer (opt-in)

`@mosaicoo/kanban/designer` ships a full visual designer for the board config:
pipeline (columns/lanes/rules), declarative card blocks, sample data and theme
tokens — with live preview and import/export in the exact JSON the runtime
consumes. It is an isolated entry point: only consumers importing it need
`@angular/material` + `@angular/forms` (optional peers).

```html
<mos-kanban-designer
  [config]="initialConfig"
  [registry]="hostRegistry"
  (configChange)="persist($event)"
/>
```

Try it in the playground via the “🎨 Designer” toolbar button. Details:
[docs/04-designer.md](docs/04-designer.md).

## License

Released under the [MIT License](LICENSE). Versions published up to 0.4.0 (and the `0.3.x` line already on npm) remain under Apache-2.0.

## Contributing & community

Contributions follow a fork → PR → review flow. Read
[CONTRIBUTING.md](CONTRIBUTING.md) first (architecture rules, DCO sign-off,
conventional commits). Be kind — see the [Code of Conduct](CODE_OF_CONDUCT.md).
Security issues go through the private channel in [SECURITY.md](SECURITY.md),
**never** a public issue.

## Releasing

```bash
npm run release:dry                     # preview bump + changelog
npx standard-version --release-as 0.3.0 # bump, changelog, tag (see docs/03)
git push origin main                    # push the release commit
git push origin v0.3.0                  # push the tag NOMINALLY → triggers publish
```

> Push the release tag by name, **not** `git push --follow-tags`: an older
> annotated tag (`v0.1.0`) is an ancestor of `main` and would be dragged along,
> firing a Release for an already-published version. Full flow and pitfalls:
> [docs/03-publicacao.md](docs/03-publicacao.md).

The release CI runs build → tests → e2e → **package health gate** before
publishing via npm Trusted Publishing (no token in the repo). See
[docs/03-publicacao.md](docs/03-publicacao.md) for the one-time Trusted
Publisher setup and the GitHub Pages / Module Federation plugin steps.
