# @mosaicoo/kanban

> Flexible board engine and Angular UI for Kanban-style visual organization —
> configurable columns, swimlanes and dynamic grouping, powered by a headless,
> zero-dependency core.

**Status: pre-release (0.x).** Requires **Angular 22+** (`core`/`common`/`cdk` as peers; `forms` and `material` only for the `designer` entry point). The API is under active construction; see the
[roadmap](https://github.com/mosaicoo/mosaicoo-kanban/blob/main/docs/01-arquitetura.md).

## What it is

A professional board component that works as a classic Kanban out of the box,
yet is configurable enough to represent any stage/row/column/grouping-based
visual model — port lineups, sales pipelines, operational queues — **without
any business rule living in its core**.

- **`@mosaicoo/kanban/core`** — headless engine in pure TypeScript with
  **zero dependencies** (no Angular, no DOM, no RxJS): models, immutable
  state, commands, movement rules, grouping, sorting, events, undo/redo.
- **`@mosaicoo/kanban/ui`** — Angular standalone components: board, columns,
  swimlanes, cards, drag and drop, accessibility.
- **`@mosaicoo/kanban/adapters`** — persistence/real-time contracts. The
  library never persists anything on its own; the host provides the adapter.
- **`@mosaicoo/kanban/designer`** — opt-in visual designer for the board
  config (`<mos-kanban-designer>`): pipeline, declarative card blocks, sample
  data and theme tokens, with live preview and import/export. Isolated entry
  point — only this one needs `@angular/material` + `@angular/forms` (optional
  peers), so board-only consumers don't pay for them.

## Design principles

1. **Progressive configuration** — a simple Kanban takes ~10 lines; advanced
   features are opt-in.
2. **Serializable config** — the whole board definition is JSON: it can be
   edited by a host configuration screen and stored in a database. Custom code
   plugs in through a named registry, never inline functions.
3. **Domains are data** — classic Kanban, port lineup, real-estate pipeline
   are config templates, not code.
4. **Theming by design tokens** — every visual detail reads `--mkb-*` custom
   properties with a fallback chain, so it inherits the Mosaicoo Design System
   automatically when embedded, and ships its own default theme elsewhere
   (`import '@mosaicoo/kanban/styles/kanban-tokens.css'`).
5. **Instance hygiene** — no global state, no module stores: multiple boards
   (or tenants, at the host's discretion) never leak into each other.

## License & repository

Released under the [MIT License](LICENSE). Developed by [Mosaicoo](https://github.com/mosaicoo). Source, docs (pt-BR) and
demos: [mosaicoo/mosaicoo-kanban](https://github.com/mosaicoo/mosaicoo-kanban).
