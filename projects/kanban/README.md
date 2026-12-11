# @mosaicoo/kanban

A board engine and Angular components for Kanban-style boards. Columns,
swimlanes, grouping, rules and card layouts are defined in a JSON
configuration, and the behavior lives in a headless core with no dependencies.

## Entry points

| Import path | Contents |
|---|---|
| `@mosaicoo/kanban/core` | Headless engine in plain TypeScript: model, state, commands, rules, events, undo/redo. No dependencies. |
| `@mosaicoo/kanban/ui` | Angular standalone components: board, columns, swimlanes, cards, drag and drop, keyboard support. |
| `@mosaicoo/kanban/adapters` | Persistence and real-time contracts, plus reference adapters. |
| `@mosaicoo/kanban/designer` | Optional visual editor for board configurations. |
| `@mosaicoo/kanban` | Re-exports `core` and `ui`. |

## Requirements

Angular 22 (`@angular/core`, `@angular/common` and `@angular/cdk`). The
`designer` entry point also needs `@angular/forms` and `@angular/material`,
which are optional peer dependencies. For Angular 21, use the `0.3.x` line.

## Installation

```bash
npm install @mosaicoo/kanban @angular/cdk
```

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

To use the default theme, add `@mosaicoo/kanban/styles/kanban-tokens.css` to
the global styles of your application. The components also work without it.

## Documentation

- [Getting started](https://github.com/mosaicoo/mosaicoo-kanban/blob/main/docs/getting-started.md)
- [Configuration](https://github.com/mosaicoo/mosaicoo-kanban/blob/main/docs/configuration.md)
- [API reference](https://github.com/mosaicoo/mosaicoo-kanban/blob/main/docs/api.md)
- [All guides](https://github.com/mosaicoo/mosaicoo-kanban/tree/main/docs)
- [Changelog](https://github.com/mosaicoo/mosaicoo-kanban/blob/main/CHANGELOG.md)

## License

[MIT](https://github.com/mosaicoo/mosaicoo-kanban/blob/main/LICENSE)
