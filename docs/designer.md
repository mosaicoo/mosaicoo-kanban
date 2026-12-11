# Designer

`@mosaicoo/kanban/designer` provides `<mos-kanban-designer>`, a visual editor
for a `BoardConfig`. It edits columns, lanes, rules, sorting, the declarative
card, sample items and theme tokens, shows a live preview, and imports and
exports the exact JSON that the board consumes at runtime.

The designer is a separate entry point. It is the only part of the package that
uses `@angular/material` and `@angular/forms`, which are optional peer
dependencies. Applications that only render boards do not need them.

## Usage

```ts
import { MosKanbanDesigner } from '@mosaicoo/kanban/designer';
```

```html
<mos-kanban-designer
  [config]="initialConfig"
  [theme]="initialTheme"
  [registry]="registry"
  storageKey="my-board-draft"
  (configChange)="saveConfig($event)"
  (themeChange)="saveTheme($event)"
/>
```

| Input | Type | Description |
|---|---|---|
| `config` | `BoardConfig \| null` | Initial configuration. Without it, the designer restores the saved draft, or starts from a default board. |
| `theme` | `Record<string, string> \| null` | Initial token values, for example `{ "--mkb-accent": "#00796b" }`. |
| `registry` | `KanbanRegistry` | Registry used by the preview, so that icons, rules and formatters resolve as they do at runtime. |
| `storageKey` | `string` | `localStorage` key of the automatic draft. Default `mkb-designer-draft`. An empty string disables the draft. |

| Output | Payload | Emitted when |
|---|---|---|
| `configChange` | `BoardConfig` | The configuration changes and is valid. |
| `themeChange` | `Record<string, string>` | A theme token changes. |

The application needs an Angular Material theme, because the designer uses
Material tabs and menus.

## Editing

The designer has five tabs:

| Tab | Edits |
|---|---|
| Pipeline | Column and lane axes (static or derived), groups, limits, locked groups, reordering, group sorting, transitions, named rules, item sorting and the read-only flag |
| Card | The block tree of the declarative card, including nested `row` blocks, and the properties of the selected block |
| Data | Sample items with free fields, the entries of `items` blocks, and initial filters |
| Theme | `--mkb-*` tokens, grouped by spacing, colors and shape. Only changed tokens are kept. |
| JSON | The configuration as JSON, editable and applied on demand |

The configuration is validated with `validateConfig` after every change. An
invalid configuration does not break the preview: the preview keeps the last
valid configuration, and the errors are listed with their paths. The preview is
a real board created with `createBoard`.

Columns, lanes and card blocks can be reordered by dragging or with the arrow
buttons.

## Import and export

| File | Content | Purpose |
|---|---|---|
| `board-config.json` | A plain `BoardConfig` | What `createBoard` and `loadBoard` consume |
| `board-design.json` | `{ "version": 1, "config": ..., "theme": ... }` | Full round trip of the designer |
| `kanban-theme.css` | A `:root` rule with the changed tokens | Theme stylesheet for the host application |

One importer accepts both JSON formats and detects a design file by its
`config` field.

- A design file describes the whole design. Its `theme` is applied, and a
  design file without `theme` resets the theme to the defaults.
- A plain `BoardConfig` contains only structure, so the current theme is kept.

An invalid import returns the validation errors and leaves the current design
unchanged. The CSS export is one-way: to edit a theme again, import the design
file.

## Building a custom design screen

`DesignerStore` holds the designer state and can be provided in your own
component. It exposes the configuration and theme as signals, the validation
result, a preview board, and methods to update, import, export and save drafts.
`BLOCK_FIELDS` describes the editable properties of each block type,
`TOKEN_GROUPS` describes the theme tokens, and `BLOCK_TYPE_LABELS` holds the
display names of block types.

## Appearance

The designer has its own token layer, `--mkbd-*`. Each of these tokens falls
back to a generic host token, such as `--color-primary`, `--color-surface` or
`--radius-md`, and then to a built-in value. A host that defines those tokens
is followed automatically. The designer also follows a dark theme set with
`data-theme="dark"` on an ancestor element.

These tokens do not affect the preview board, which uses the `--mkb-*` tokens of
the host page. The preview therefore shows the board as it will look in the
application.

## Limitations

- The `map` option of `tag` and `badge` blocks and the initial filters are
  edited as raw JSON.
- File downloads use an anchor element with a `Blob`. In environments without
  downloads, call the export methods of `DesignerStore` directly.
- The designer's labels are currently in Brazilian Portuguese.
