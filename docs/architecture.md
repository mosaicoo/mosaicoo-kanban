# Architecture

`@mosaicoo/kanban` is one npm package with four entry points. A headless core
holds the whole behavior. The Angular layer renders it and turns gestures into
commands.

```
@mosaicoo/kanban/core       plain TypeScript, no dependencies
        ^
@mosaicoo/kanban/ui         Angular components (CDK drag and drop)
        ^
@mosaicoo/kanban/designer   optional configuration editor (Angular Material)

@mosaicoo/kanban/adapters   persistence contracts; depends on core only
```

Dependencies only point toward the core. The UI uses only the public API of the
core, and the designer uses only the public APIs of the UI and the core.

## Principles

- **Headless core.** The core does not import Angular, the DOM or RxJS. It can
  be tested without a browser and used from other frameworks.
- **Configuration is data.** A `BoardConfig` is plain JSON. Custom code is
  registered in a `KanbanRegistry` and referenced by name, so a configuration
  can be stored and transmitted without losing anything. Domain-specific
  boards are configurations, not code in the library.
- **No business rules in the library.** The core moves items, checks generic
  constraints (locked groups, transitions, work-in-progress limits) and calls
  the named rules and permission checks supplied by the host.
- **Instance isolation.** There is no global state: no singletons, no
  module-level stores and no fixed storage keys. Each board instance owns its
  state, history, registry and listeners.
- **No persistence of its own.** Data enters and leaves only through an adapter
  provided by the host.

## State and commands

Each board has a small store with an immutable state. Every change produces a
new frozen snapshot and notifies the subscribers.

All changes are commands executed through `execute`. Data commands record an
inverse command in the undo history. Undo and redo re-run the rule checks,
because the board may have changed in the meantime.

Validation is written once and used twice. `canMove`, `canMoveGroup` and
`canMoveEntry` run the same checks as the corresponding commands, without
applying anything. The UI uses them to show valid drop targets, so a preview
always matches the result of the drop. Named rules must therefore be pure
functions.

`before:*` events can cancel a command after the checks have passed.
`after:*` events and the `change` event report applied changes.

## Persistence and real-time updates

`bindAdapter` connects a board to a `KanbanDataAdapter`:

1. A user change is applied locally first.
2. The corresponding `KanbanChange` is queued, and changes are persisted one at
   a time, in order.
3. When `persist` rejects, the change is reverted with `applyRemote`, outside
   the undo history, and `onPersistError` is called.
4. Changes pushed by the adapter's `connect` are applied with `applyRemote`.
   They are not persisted again, they are not added to the local undo history,
   and they are not checked against rules or permissions, because they already
   happened at the source. The last write wins.

Multi-tenancy, authentication and authorization of data are concerns of the
host. The host provides an adapter already scoped to the current user or
tenant, and an optional `can` function for permissions.

## Drag and drop

The UI uses `@angular/cdk/drag-drop`. Cards, columns, lanes and entries each use
separate drop lists that are connected explicitly with
`cdkDropListConnectedTo`:

- each cell is connected to the other cells;
- the column list and the lane list are not connected to anything;
- the entry list of a card is connected to the entry lists of other cards only
  when `move-across` is enabled, and only for the same field.

No `cdkDropListGroup` is used. A group would also connect the column and lane
lists, which are ancestors of the cells, to the card lists, and the CDK would
then resolve drop targets incorrectly. With explicit connections, a gesture can
only reach targets of its own level.

The drop handlers call the core through small functions (`canEnterCell`,
`resolveDropIndex` and `executeDrop`). They contain no rules, so the drag
mechanism could be replaced without touching the core.

The CDK does not cancel a drag on Escape. The board arms a per-instance
`DragCancelFlag` and ends the gesture. The drop handlers consume the flag and
execute nothing, and the elements return to their places because the UI
renders the unchanged state.

## Theming

Styles read `--mkb-*` custom properties with a fallback chain to generic host
tokens and then to built-in values. See [Theming](theming.md).

## Dependencies

| Kind | Package | Used by |
|---|---|---|
| dependency | `tslib` | all entry points |
| peer | `@angular/core`, `@angular/common` `>=22 <23` | `ui`, `designer` |
| peer | `@angular/cdk` `>=22 <23` | `ui` (drag and drop, scrolling) |
| optional peer | `@angular/forms`, `@angular/material` `>=22 <23` | `designer` only |

The core has no dependencies.

## Repository layout

```
projects/kanban/          the @mosaicoo/kanban library
  core/                   headless engine
  ui/                     Angular components
  adapters/               persistence contracts and reference adapters
  designer/               configuration editor
  styles/                 kanban-tokens.css (default theme)
  src/                    primary entry point and public API guard-rail
projects/playground/      demo application, with JSON board templates
e2e/                      Playwright tests that run against the playground
scripts/                  release and package verification scripts
docs/                     documentation
```
