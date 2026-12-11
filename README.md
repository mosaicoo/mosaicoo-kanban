# mosaicoo-kanban

[![CI](https://github.com/mosaicoo/mosaicoo-kanban/actions/workflows/ci.yml/badge.svg)](https://github.com/mosaicoo/mosaicoo-kanban/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@mosaicoo/kanban)](https://www.npmjs.com/package/@mosaicoo/kanban)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

`@mosaicoo/kanban` is a board engine and a set of Angular components for
Kanban-style boards. Columns, swimlanes, grouping, rules and card layouts are
defined in a JSON configuration, and the behavior lives in a headless core with
no dependencies.

## Features

- **Columns and swimlanes**, either declared or derived from item fields.
- **Rules**: work-in-progress limits, locked groups, allowed transitions,
  named rules supplied by the host, and permission checks.
- **Drag and drop** of cards, columns, lanes and card entries, with full
  previews, Escape to cancel, touch support and keyboard equivalents.
- **Declarative cards** composed of 18 block types: text, numbers, dates,
  images, tags, avatars, checklists, progress bars, actions and more.
- **Undo and redo**, filters, text search, selection and context menus.
- **Persistence through adapters**, with optimistic updates, automatic rollback
  and real-time changes.
- **Theming with CSS custom properties**, no Sass or build step required.
- **A visual designer** that edits and exports board configurations.
- **A headless core** in plain TypeScript, usable without Angular.

## Installation

```bash
npm install @mosaicoo/kanban @angular/cdk
```

The designer also needs `@angular/forms` and `@angular/material`.

## Usage

```ts
import { Component } from '@angular/core';
import { createBoard } from '@mosaicoo/kanban/core';
import { MosKanbanBoard } from '@mosaicoo/kanban/ui';

@Component({
  selector: 'app-board',
  imports: [MosKanbanBoard],
  template: `<mos-kanban-board [board]="board" />`,
})
export class BoardComponent {
  protected readonly board = createBoard({
    columns: [
      { id: 'todo', title: 'To do' },
      { id: 'doing', title: 'Doing', limit: 3 },
      { id: 'done', title: 'Done' },
    ],
    items: [{ id: '1', title: 'First task', column: 'todo' }],
  });
}
```

Continue with [Getting started](docs/getting-started.md).

## Documentation

- [Getting started](docs/getting-started.md)
- [Configuration](docs/configuration.md)
- [API reference](docs/api.md)
- [Interaction and accessibility](docs/interaction.md)
- [Theming](docs/theming.md)
- [Designer](docs/designer.md)
- [Architecture](docs/architecture.md)
- [Development](docs/development.md)
- [Releasing](docs/releasing.md)

## Compatibility

| `@mosaicoo/kanban` | Angular |
|---|---|
| `0.4.x` | 22 |
| `0.3.x` | 21 |

Install the Angular 21 line with `npm install @mosaicoo/kanban@0.3`. The `core`
entry point has no Angular dependency.

## Limitations

- Built-in texts are in Brazilian Portuguese and cannot be translated yet. This
  covers the board's loading, empty and error states, the search box,
  screen-reader announcements, the designer labels and the messages of
  `validateConfig`. Rejection reasons such as `wip-limit` are stable codes that
  applications can translate.
- Every card is rendered. There is no virtualization for very large boards.

## Development

Requires Node.js 22.22.3+, 24.15+ or 26+.

```bash
npm ci
npm start            # serve the playground
npm test             # unit tests
npm run e2e          # end-to-end tests (Playwright)
npm run build        # build the library
```

See [Development](docs/development.md) for the full list of commands and the
test setup.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before
opening a pull request, and follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Do not report vulnerabilities in public issues. Follow
[SECURITY.md](SECURITY.md) to report them privately.

## Support

Use [GitHub Issues](https://github.com/mosaicoo/mosaicoo-kanban/issues) for
bug reports, feature requests and questions.

## Project status

The project is maintained and published on npm. It is in the `0.x` series:
minor releases may contain breaking changes, which are listed in the
[changelog](CHANGELOG.md).

## License

[MIT](LICENSE). Versions published up to 0.4.0, and the `0.3.x` line, were
released under Apache-2.0.
