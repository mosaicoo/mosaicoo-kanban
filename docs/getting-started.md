# Getting started

This guide installs `@mosaicoo/kanban`, renders a first board and explains
where to go next.

## Requirements

| Requirement | Version |
|---|---|
| Angular (`@angular/core`, `@angular/common`) | `>=22.0.0 <23.0.0` |
| Angular CDK (`@angular/cdk`) | `>=22.0.0 <23.0.0` |
| Angular Forms and Angular Material | `>=22.0.0 <23.0.0`, only for the `designer` entry point |

The `core` entry point has no runtime dependencies and does not require
Angular. Applications on Angular 21 can use the `0.3.x` line
(`npm install @mosaicoo/kanban@0.3`).

## Installation

```bash
npm install @mosaicoo/kanban @angular/cdk
```

If you use the board designer, also install its optional peers:

```bash
npm install @angular/forms @angular/material
```

## Entry points

| Import path | Contents |
|---|---|
| `@mosaicoo/kanban/core` | Headless engine in plain TypeScript: model, state, commands, rules, events, undo/redo. |
| `@mosaicoo/kanban/ui` | Angular standalone components that render a board created by the core. |
| `@mosaicoo/kanban/adapters` | Persistence and real-time contracts, plus reference adapters. |
| `@mosaicoo/kanban/designer` | Optional visual editor for the board configuration. |
| `@mosaicoo/kanban` | Re-exports `core` and `ui`. |
| `@mosaicoo/kanban/styles/kanban-tokens.css` | Optional default theme. |

## A first board

Create the board with `createBoard` and pass it to `<mos-kanban-board>`:

```ts
import { Component, OnDestroy } from '@angular/core';
import { createBoard, MoveEventData } from '@mosaicoo/kanban/core';
import { MosKanbanBoard } from '@mosaicoo/kanban/ui';

@Component({
  selector: 'app-tasks',
  imports: [MosKanbanBoard],
  template: `<mos-kanban-board [board]="board" (itemMove)="onMove($event)" />`,
})
export class TasksComponent implements OnDestroy {
  protected readonly board = createBoard({
    columns: [
      { id: 'todo', title: 'To do' },
      { id: 'doing', title: 'Doing', limit: 3 },
      { id: 'done', title: 'Done' },
    ],
    items: [
      { id: '1', title: 'Write the spec', column: 'todo' },
      { id: '2', title: 'Review the design', column: 'doing' },
    ],
  });

  protected onMove(event: MoveEventData): void {
    console.log('moved', event.item.id);
  }

  ngOnDestroy(): void {
    this.board.destroy();
  }
}
```

Each item is placed in a column by the value of its `column` field. Cards can
be dragged between columns, reordered inside a column and moved with the
keyboard. The `limit` of 3 on "Doing" is a work-in-progress limit: a move that
would exceed it is rejected.

Without a card configuration, each card shows the item's `title` field, or its
`id` when there is no title.

## Theme

The components work without any stylesheet, because every style rule falls
back to built-in values. To use the default theme and override it with your
own values, add the tokens file to the global styles in `angular.json`:

```json
"styles": [
  "@mosaicoo/kanban/styles/kanban-tokens.css",
  "src/styles.css"
]
```

See [Theming](theming.md) for the list of tokens and the CSS class contract of
card blocks.

## Next steps

- [Configuration](configuration.md): columns, swimlanes, grouping, filters,
  rules and declarative cards.
- [API reference](api.md): every public export, by entry point.
- [Interaction](interaction.md): drag and drop, keyboard support and
  accessibility.
- [Designer](designer.md): the visual configuration editor.
