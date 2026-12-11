# API reference

This page lists the public API of each entry point. Anything not exported from
an entry point is internal and can change without notice. The runtime exports
of every entry point are frozen by a test, `projects/kanban/src/api-surface.spec.ts`,
so a change to them is always deliberate.

The `@mosaicoo/kanban` entry point re-exports everything from `core` and `ui`.

## `@mosaicoo/kanban/core`

Plain TypeScript with no runtime dependencies. It does not use Angular, the
DOM or RxJS, so it also runs in Node.js and in other frameworks.

### Functions and constants

| Export | Description |
|---|---|
| `createBoard(config, options?)` | Validates the configuration and returns a `KanbanBoard`. Throws when the configuration is invalid. `options` accepts a `registry` and a `host` context. |
| `validateConfig(config)` | Validates a configuration without throwing. Returns `{ valid, errors }`. |
| `KanbanRegistry` | Named registry for custom code. Methods: `register(name, value)` (chainable), `get(name)`, `has(name)`, `names()`. |
| `entriesOf(item, field)` | Returns the entries stored in an item field, or an empty array. |
| `isFieldBlock(type)` | Tells whether a card block type reads an item field. |
| `KANBAN_BLOCK_TYPES` | The list of card block types. |
| `MOVE_REASONS` | Standard rejection reasons (see below). |
| `MKB_VERSION` | The package version at runtime. |

### `KanbanBoard`

A board instance holds an immutable state, applies commands, checks rules,
emits events and keeps an undo history of up to 100 commands. Instances share
nothing with each other.

| Member | Description |
|---|---|
| `state` | Current immutable `BoardState`: `items`, `filters`, `selection`, `readOnly`, `columnOrder`, `laneOrder`. |
| `registry` | The registry used by this board. |
| `cardConfig` | The declarative card configuration, or `undefined`. |
| `locale` | The host locale, or `undefined`. |
| `subscribe(listener)` | Calls `listener(state)` after every state change. Returns an unsubscribe function. |
| `on(event, handler)` | Listens to a board event. Returns an unsubscribe function. |
| `execute(command)` | Applies a command and returns a `CommandResult`. |
| `applyRemote(command)` | Applies a data command that already happened elsewhere. It skips the undo history, `before:*` events, the read-only flag, rules and permissions. The structure is still checked. |
| `canMove(itemId, target)` | Runs the move checks without applying the move. |
| `canMoveGroup(axis, groupId, index)` | Runs the group reorder checks without applying them. |
| `canMoveEntry(move)` | Runs the entry move checks without applying the move. |
| `isReorderable(axis)` | Tells whether the axis groups can be reordered. |
| `undo()`, `redo()` | Undo or redo the last data command. Rules are checked again. `before:*` events are not emitted. |
| `canUndo`, `canRedo` | Whether there is something to undo or redo. |
| `columns()`, `lanes()` | Resolved groups with their item counts. `lanes()` returns `null` when the board has no lanes. |
| `itemsIn(column, lane?)` | Items of a cell, in display order, ignoring filters. |
| `visibleItemsIn(column, lane?)` | Items of a cell that pass the active filters. |
| `isVisible(item)` | Tells whether an item passes the active filters. |
| `getItem(id)`, `find(predicate)` | Look up items. |
| `entries(cardId, field)` | Entries of a card field. |
| `destroy()` | Releases listeners and history. Later commands return `destroyed`. |

### Commands

Every command returns `{ ok: true }` or `{ ok: false, reason }`.

| Command | Fields |
|---|---|
| `moveItem` | `itemId`, `to: { column?, lane?, index? }`. Omitted sides keep the current position. Without `index`, the item goes to the end of the cell. |
| `addItem` | `item`, `to?` |
| `updateItem` | `itemId`, `changes` |
| `removeItem` | `itemId` |
| `moveGroup` | `axis` (`columns` or `lanes`), `groupId`, `index` |
| `moveEntry` | `cardId`, `field`, `entryId`, `index`, `toCardId?`, `toField?`. `index` counts positions in the target list without the moved entry. |
| `addEntry` | `cardId`, `field`, `entry`, `index?` |
| `updateEntry` | `cardId`, `field`, `entryId`, `changes` |
| `removeEntry` | `cardId`, `field`, `entryId` |
| `setFilters` | `filters` |
| `setSelection` | `itemIds`. Unknown ids are ignored. |
| `setReadOnly` | `readOnly` |

Data commands (items, groups and entries) are recorded for undo. `setFilters`,
`setSelection` and `setReadOnly` are not.

### Events

| Event | Payload |
|---|---|
| `change` | The new `BoardState`. |
| `before:move`, `after:move` | `{ item, from, to, index? }` |
| `before:add`, `after:add` | `{ item }` |
| `before:update`, `after:update` | `{ item, previous, changes }` |
| `before:remove`, `after:remove` | `{ item }` |
| `before:group-move`, `after:group-move` | `{ axis, groupId, from, to, order }` |
| `before:entry-move`, `after:entry-move` | `{ entry, from, to }`, where `from` and `to` are `{ cardId, field, index }` |
| `before:entry-update`, `after:entry-update` | `{ op, cardId, field, entry, previous?, changes? }`, where `op` is `add`, `update` or `remove` |

`before:*` events receive a cancelable wrapper with `data`, `canceled`,
`reason` and `cancel(reason?)`. Canceling rejects the command. Prefer named
rules for validation, because rules also run during drag previews, while
`before:*` listeners run only on commit.

### Rejection reasons

`MOVE_REASONS` contains `read-only`, `locked`, `transition-not-allowed`,
`wip-limit`, `not-found`, `unknown-group`, `forbidden`, `not-reorderable`,
`canceled` and `destroyed`. Other commands can also return `invalid-item`,
`duplicate-id`, `immutable-id`, `invalid-entry`, `duplicate-entry`,
`entry-not-found`, `nothing-to-undo` and `nothing-to-redo`. Named rules return
their own reason strings.

### Main types

`BoardConfig`, `BoardState`, `KanbanItem`, `KanbanEntry`, `KanbanGroupDef`,
`KanbanGroup`, `KanbanAxisConfig`, `KanbanAxisInput`, `KanbanSortConfig`,
`KanbanFilter`, `KanbanTransition`, `KanbanRulesConfig`, `KanbanCommand`,
`CommandResult`, `MoveTarget`, `CellRef`, `EntryRef`, `KanbanEvents`,
`CancelableEvent`, `MoveRuleContext`, `EntryMoveContext`, `KanbanRuleFn`,
`KanbanEntryRuleFn`, `KanbanItemPredicate`, `KanbanHostContext`,
`KanbanAction`, `CreateBoardOptions`, `ValidationResult`, `ValidationIssue`,
`KanbanCardConfig`, `KanbanBlock` and one interface per block type.

## `@mosaicoo/kanban/ui`

Angular standalone components. They render a `KanbanBoard` and translate user
gestures into core commands. They hold no business rules.

### `<mos-kanban-board>`

| Input | Type | Description |
|---|---|---|
| `board` | `KanbanBoard \| null` | The board to render. |
| `loading` | `boolean` | Shows a loading state. |
| `error` | `string \| null` | Shows an error message instead of the board. |
| `showSearch` | `boolean` | Shows a search box that manages a text filter. |
| `itemActions` | `KanbanItemAction[]` | Context menu actions (`{ id, label, disabled? }`). Empty means no menu. |

| Output | Payload | Emitted when |
|---|---|---|
| `itemClick` | `KanbanItem` | A card is clicked or activated with Enter. |
| `itemMove` | `MoveEventData` | An item moved, from any source: drag, keyboard, command or undo. |
| `moveRejected` | `{ itemId, columnId, laneId?, reason }` | A drop was rejected by the rules. |
| `itemAction` | `{ item, actionId }` | A context menu action or a card `actions` block button was used. |
| `entryAction` | `{ card, entry, actionId }` | An entry action was used. |
| `dragStarted`, `dragEnded` | `{ kind, id }` | A drag starts or ends. `kind` is `card`, `column`, `lane` or `entry`. |
| `dragCanceled` | `{ kind, id }` | A drag was canceled with Escape. It is emitted in addition to `dragEnded`. |

The board handles selection itself: a click selects a card, and Ctrl or Cmd
plus click toggles it.

### Custom card template

Project an `ng-template` with the `mosKanbanCard` directive to render cards
with your own markup. It takes precedence over `config.card`.

```html
<mos-kanban-board [board]="board">
  <ng-template mosKanbanCard let-item>
    <strong>{{ item['title'] }}</strong>
  </ng-template>
</mos-kanban-board>
```

Import `MosKanbanCardDef` in the component that uses the directive.

### Building blocks

The board is composed of the following exports. Most applications use only
`MosKanbanBoard` and `MosKanbanCardDef`.

| Export | Description |
|---|---|
| `MosKanbanColumn`, `MosKanbanCell`, `MosKanbanCard`, `MosKanbanCardBlocks` | Components used inside the board: column header, drop cell, default card and declarative card. |
| `canEnterCell`, `resolveDropIndex`, `executeDrop` | Translate a drop at a visible position into a `moveItem` command, taking active filters into account. |
| `cellListId`, `entriesListId` | Stable DOM ids of the drop lists of a cell and of a card's entries. |
| `DragCancelFlag` | Per-board service that cancels a drag in progress. |
| `formatText`, `formatNumber`, `formatDate`, `formatRelative`, `initials`, `resolveIcon` | Formatting helpers used by the declarative card. |

## `@mosaicoo/kanban/adapters`

The library never stores data by itself. Data is loaded and persisted through
an adapter provided by the host.

### `KanbanDataAdapter`

```ts
interface KanbanDataAdapter {
  load(): Promise<BoardConfig>;
  persist(change: KanbanChange): Promise<void>;
  connect?(push: (change: KanbanChange) => void): () => void;
}
```

`KanbanChange` describes one data change: `move`, `add`, `update`, `remove`,
`move-group`, `move-entry` or `update-entry`. Every change also carries
`items`, the full item list after the change, for adapters that store
snapshots. Adapters that persist one change at a time use the specific fields.
`connect` is optional and delivers changes made elsewhere. It must not echo
changes made locally.

### Functions

| Export | Description |
|---|---|
| `bindAdapter(board, adapter, options?)` | Connects a board to an adapter and returns a function that disconnects it. Each local data change is queued and persisted in order. If `persist` rejects, the change is rolled back and `onPersistError(error, change)` is called. Set `rollbackOnError: false` to keep the change. Remote changes from `connect` are applied with `applyRemote`. |
| `loadBoard(adapter, options?)` | Loads the configuration, creates the board and binds the adapter. Accepts the options of `createBoard` and `bindAdapter`. It does not return the disconnect function: call `bindAdapter` directly when you need it. |

### Reference adapters

| Export | Description |
|---|---|
| `MemoryKanbanAdapter(seed, options?)` | Keeps the data in memory. `failOn(change)` simulates rejected writes, and `emitRemote(change)` simulates a change from a server. For tests and demos. |
| `LocalStorageKanbanAdapter(storageKey, seed)` | Stores the configuration in `localStorage` under the given key. Changes made in other browser tabs arrive through `connect`. `clear()` removes the stored data. |
| `RestKanbanAdapter({ loadUrl, persistUrl, headers?, fetchImpl? })` | Loads the configuration with `GET loadUrl` and sends each change as JSON with `POST persistUrl`. It does not implement `connect`. Use it as a starting point for your own adapter. |

## `@mosaicoo/kanban/designer`

Requires `@angular/forms` and `@angular/material`. See [Designer](designer.md).

| Export | Description |
|---|---|
| `MosKanbanDesigner` | The `<mos-kanban-designer>` component. |
| `DesignerStore` | The designer state service, for building a custom design screen. |
| `TOKEN_GROUPS`, `BLOCK_FIELDS`, `BLOCK_TYPE_LABELS` | The tables that generate the theme and card block editors. |
| `KanbanDesignFile`, `KanbanDesignTheme`, `BlockFieldDef`, `FieldKind`, `TokenDef`, `TokenGroup` | Types. |
