# Configuration

A board is described by a `BoardConfig` object. The whole configuration is
plain JSON: it contains no functions and no markup, so it can be stored in a
database, sent over the network and edited by a configuration screen. Custom
code, such as validation rules, filter predicates, icons and formatters, is
registered in a `KanbanRegistry` and referenced from the configuration by
name.

```ts
interface BoardConfig {
  columns: KanbanAxisInput;     // required
  lanes?: KanbanAxisInput;      // swimlanes
  items?: KanbanItem[];
  sort?: KanbanSortConfig;
  filters?: KanbanFilter[];
  rules?: KanbanRulesConfig;
  readOnly?: boolean;
  card?: KanbanCardConfig;      // declarative card
}
```

`createBoard(config, options)` validates the configuration and throws when it
is structurally invalid. To check a configuration without throwing, for
example one loaded from a database, call `validateConfig(config)` first. It
returns `{ valid, errors }`, and each error has a `path` and a `message`.

## Items

An item is any JSON object with a string `id`. All other fields are free, and
the board uses them to place the item on its axes.

```json
{ "id": "T-1", "title": "Write the spec", "column": "todo", "owner": "Ana" }
```

Item ids must be unique. Commands cannot change an item's `id`.

## Axes: columns and lanes

A board has a required column axis and an optional lane axis. A cell is the
intersection of a column and a lane. Each item belongs to the cell given by the
values of its axis fields.

An axis is either static or derived.

- **Static axis.** The groups are declared. The item field named by `field`
  (default `column` for columns and `lane` for lanes) holds the group id.
- **Derived axis.** No groups are declared. The groups are the distinct values
  of `field` found in the items. A derived axis requires an explicit `field`.

An array of groups is shorthand for a static axis with the default field.

```json
{
  "columns": ["todo", "doing", "done"],
  "lanes": { "field": "team" }
}
```

### Axis options

| Option | Type | Description |
|---|---|---|
| `field` | `string` | Item field that positions the item on this axis. |
| `groups` | `Array<string \| KanbanGroupDef>` | Declared groups. Omit it for a derived axis. |
| `sortGroups` | `'asc' \| 'desc'` | Sorts groups by id. Without it, groups keep the declared order, or the order of first appearance on a derived axis. |
| `reorderable` | `boolean` | Lets users reorder the groups. Default `false`. Applies only to a static axis without `sortGroups`. |

### Group options

| Option | Type | Description |
|---|---|---|
| `id` | `string` | Required and unique within the axis. |
| `title` | `string` | Header text. Defaults to the id. |
| `limit` | `number` | Work-in-progress limit. A move that would exceed it is rejected with `wip-limit`. On a column, adding an item beyond the limit is also rejected. |
| `locked` | `boolean` | Items cannot be moved into or out of the group. On a column, items cannot be added either. Rejections use `locked`. |
| `meta` | `object` | Free metadata for the host. The UI reads only `meta.color`, which tints the column header. |

## Sorting

Without `sort`, items keep their manual order, which users change by dragging.
With `sort`, items in each cell are ordered by a field.

```json
{ "sort": { "field": "priority", "direction": "desc" } }
```

## Filters

Filters hide items without removing them. Several filters combine with AND.

| Filter | Matches when |
|---|---|
| `{ "field": "owner", "equals": "Ana" }` | the field is strictly equal to the value. |
| `{ "field": "status", "oneOf": ["a", "b"] }` | the field is one of the values. |
| `{ "text": "spec", "fields": ["title"] }` | any of the fields contains the text. The comparison ignores letter case and diacritics. Without `fields`, all fields are searched. |
| `{ "rule": "filter:overdue" }` | the predicate registered under that name returns `true`. An unregistered name does not filter anything. |

Filters can be changed at runtime with the `setFilters` command. The board's
built-in search box manages a text filter and keeps the other filters intact.

## Movement rules

A move is checked in this order. The first failing check rejects the move and
its reason is returned in the `CommandResult`.

1. The item exists (`not-found`).
2. The board is not read-only (`read-only`).
3. The host allows the action: `host.can('move', item)` (`forbidden`).
4. The target groups exist (`unknown-group`).
5. Neither the source nor the target group is locked (`locked`).
6. The column change is allowed by `rules.transitions` (`transition-not-allowed`).
7. The target column and lane are below their limits (`wip-limit`).
8. Every named rule in `rules.rules` returns `true`. Otherwise the rule's
   returned string is the reason.
9. No `before:move` listener cancels the move (`canceled`, or the reason given
   to `cancel`).

The same chain runs when the UI checks a drop target during a drag
(`board.canMove`) and when the move is committed. The result shown during the
drag is therefore always the result of the drop.

```json
{
  "rules": {
    "transitions": [
      { "from": "todo", "to": "doing" },
      { "from": "doing", "to": ["todo", "done"] }
    ],
    "rules": ["rule:owner-required"]
  }
}
```

A transition with a missing `from` or `to` matches any column on that side.
When `transitions` is present, only the listed column changes are allowed.
Moves inside the same column are not affected.

Named rules are registered as functions that receive a `MoveRuleContext` and
return `true` or a reason string. They must be pure, because they run on every
drag-over check as well as on the commit.

```ts
const registry = new KanbanRegistry().register(
  'rule:owner-required',
  (ctx: MoveRuleContext) => (ctx.to.column !== 'doing' || ctx.item['owner'] ? true : 'owner-required'),
);
const board = createBoard(config, { registry });
```

`rules.entryRules` works the same way for entries, with an
`EntryMoveContext`. The registry keys of rules and filters are used exactly as
written in the configuration. The `rule:` and `filter:` prefixes are a
convention, not a requirement. A rule name that is not registered rejects the
move.

## Host context

`createBoard` accepts a host context with permissions and a locale:

```ts
createBoard(config, {
  registry,
  host: {
    locale: 'en-US',
    can: (action, item) => action !== 'remove',
  },
});
```

`can` receives one of `move`, `add`, `update`, `remove`, `entry-move` and
`entry-update`, plus the item involved. Returning `false` rejects the command
with `forbidden`. The check runs in previews, commits, undo and redo. It does
not run for remote changes applied with `applyRemote`. The locale is used to
format numbers and dates on cards.

## Declarative cards

`card.blocks` is an ordered list of typed blocks. Any block type can appear any
number of times and in any position. No item field is special: the title is a
`text` block pointing to the field you choose.

```json
{
  "card": {
    "blocks": [
      { "type": "text", "field": "title", "variant": "title" },
      {
        "type": "row",
        "align": "between",
        "blocks": [
          { "type": "tag", "field": "priority", "map": { "high": { "label": "High", "tone": "danger" } } },
          { "type": "date", "field": "due", "relative": true }
        ]
      },
      { "type": "avatar", "nameField": "owner" }
    ]
  }
}
```

Set `card.dragHandle` to `true` to make cards draggable only by a handle. By
default, the whole card is draggable.

A card is rendered with the first available option, in this order: a
`<ng-template mosKanbanCard>` projected into the board, `config.card`, and the
default card, which shows the item's `title` or `id`.

### Block types

All blocks accept `class` (a string or an array of CSS classes) and `label`
(a short text before the value). Blocks marked with "field" read an item field
and accept `hideWhenEmpty`, which defaults to `true`.

| Type | Field | Main options |
|---|---|---|
| `text` | yes | `variant`: `title`, `subtitle`, `body`, `caption`, `highlight`; `prefix`, `suffix`, `clamp` (maximum lines), `format` (registry formatter name) |
| `number` | yes | `style`: `decimal`, `currency`, `percent`; `currency` (ISO code), `decimals`, `variant`, `prefix`, `suffix` |
| `date` | yes | `dateStyle`: `short`, `medium`, `long`, `full`; `relative` |
| `time` | yes | `timeStyle`: `short`, `medium` |
| `datetime` | yes | `dateStyle`, `timeStyle`, `relative` (takes precedence when `true`) |
| `image` | yes | `alt`, `rounded`; the field holds the image URL |
| `tag` | yes | `tone`, `map` (value to `{ label, tone, icon }`) |
| `badge` | yes | `icon`, `tone`, `map`, `showText` |
| `icon` | no | `icon` (required), `tone` |
| `avatar` | no | `nameField`, `photoField`, `hideWhenEmpty`; shows initials when there is no photo |
| `facts` | no | `items`: list of `{ field, icon, prefix, suffix, label }` shown inline |
| `items` | yes | Entries of the card; see [Entries](#entries) |
| `alert` | yes | `tone`, `icon` |
| `progress` | yes | `max`, `tone`; the field holds the current value |
| `divider` | no | none |
| `actions` | no | `items`: list of `KanbanCardAction` |
| `row` | no | `blocks` (nested blocks), `align`: `start`, `center`, `end`, `between`; `wrap` |
| `custom` | no | `renderer`: name of a registered renderer |

Tones are `neutral`, `info`, `success`, `warning` and `danger`. Numbers and
dates are formatted with `Intl`, using the host locale.

A card action has an `id`, a `label` and optionally an `icon`, a `tone` and a
`when` condition (`{ column?, lane? }`) that shows the action only in those
groups. Clicking it emits the board's `(itemAction)` output with the action id.

### Registry names used by cards

| Purpose | Registry key | Registered value |
|---|---|---|
| Icon referenced by `icon` options | `icon:<name>` | A string: an emoji, a short text or SVG markup. |
| `custom` block renderer | `renderer:<name>` | `(item) => string`, returning HTML. |
| `text` block formatter | the `format` value, as written | `(value, item) => string`. |

An icon name that is not registered is shown as plain text. Icon markup and
custom renderer output are inserted without Angular sanitization. Register only
trusted content: never build them from item data without escaping it.

## Entries

Entries are inner items of a card, such as checklist items or follow-up
actions. They are stored as an array of objects with string ids inside an item
field:

```json
{
  "id": "T-1",
  "column": "doing",
  "tasks": [
    { "id": "a", "label": "Draft", "done": true },
    { "id": "b", "label": "Review", "done": false }
  ]
}
```

The `items` block renders them:

```json
{
  "type": "items",
  "field": "tasks",
  "labelField": "label",
  "checkField": "done",
  "capabilities": ["check", "reorder", "action"],
  "actions": [{ "id": "open", "label": "Open" }],
  "showProgress": true,
  "maxVisible": 4
}
```

| Option | Description |
|---|---|
| `labelField` | Entry field shown as the label. Default `label`. |
| `checkField` | Boolean entry field. Enables the `check` capability and the progress indicator. |
| `capabilities` | `check` toggles the check field. `reorder` allows dragging inside the card. `move-across` allows dragging between cards that use the same field, and implies `reorder`. `action` shows the entry actions. Without capabilities, entries are display-only. |
| `actions` | Entry actions. They require the `action` capability and emit `(entryAction)`. |
| `showProgress` | Shows "done/total" and a progress bar. Requires `checkField`. |
| `maxVisible` | Shows only the first entries and a "+n" indicator for the rest. |

Entries are changed through the `moveEntry`, `addEntry`, `updateEntry` and
`removeEntry` commands, with the same undo, events and rule checks as items.
