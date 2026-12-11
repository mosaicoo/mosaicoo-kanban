# Theming

Every visual detail of the board reads a CSS custom property with the `--mkb-`
prefix. No build step or Sass is involved: theming is plain CSS.

## How values are resolved

Each style rule uses a fallback chain:

```css
background: var(--mkb-card-bg, var(--color-panel, #ffffff));
```

1. The `--mkb-*` token, when the host defines it.
2. For some tokens, a generic design-system token of the host page (see the
   table below). A host that already defines these tokens is followed
   automatically, including its dark theme.
3. A built-in default.

The components therefore render correctly without any stylesheet. The optional
file `@mosaicoo/kanban/styles/kanban-tokens.css` defines all `--mkb-*` tokens on
`:root` with the default theme. Import it when you want to start from the
default theme and override only some values.

| Token | Host fallback |
|---|---|
| `--mkb-surface` | `--color-background` |
| `--mkb-column-bg` | `--color-surface` |
| `--mkb-card-bg` | `--color-panel` |
| `--mkb-border` | `--color-border` |
| `--mkb-foreground` | `--color-foreground` |
| `--mkb-muted` | `--color-muted` |
| `--mkb-radius` | `--radius-md` |
| `--mkb-radius-sm` | `--radius-sm` |
| `--mkb-font` | `--font-sans` |

## Tokens

| Token | Default | Role |
|---|---|---|
| `--mkb-surface` | `#f6f5f8` | Board background |
| `--mkb-column-bg` | `#efedf3` | Column background |
| `--mkb-card-bg` | `#ffffff` | Card background |
| `--mkb-border`, `--mkb-border-strong` | `#e3e0ea`, `#c9c4d4` | Borders |
| `--mkb-foreground`, `--mkb-muted` | `#241f33`, `#6f6a7c` | Text |
| `--mkb-accent`, `--mkb-accent-contrast` | `#5e35b1`, `#ffffff` | Accent and text on accent |
| `--mkb-info`, `--mkb-success`, `--mkb-warning`, `--mkb-danger` | `#2264c4`, `#1b6e3c`, `#9a6b00`, `#b3261e` | Tones |
| `--mkb-radius`, `--mkb-radius-sm` | `10px`, `6px` | Corner radius |
| `--mkb-font` | system font stack | Font family |
| `--mkb-gap` | `12px` | Base for the column and lane gaps |
| `--mkb-column-gap`, `--mkb-lane-gap` | `var(--mkb-gap)` | Space between columns and between lanes |
| `--mkb-card-gap` | `8px` | Space between cards |
| `--mkb-entry-gap` | `4px` | Space between entries |
| `--mkb-block-gap` | `8px` | Space between card blocks |
| `--mkb-fact-gap` | `10px` | Space between inline facts |
| `--mkb-card-padding` | `10px 12px` | Card padding |
| `--mkb-cell-padding` | `4px 8px 10px` | Cell padding |
| `--mkb-header-padding` | `10px 12px` | Column and lane header padding |
| `--mkb-column-width` | `clamp(220px, 26vw, 320px)` | Column width |
| `--mkb-grid-column-width` | `var(--mkb-column-width)` | Column width in the swimlane grid |
| `--mkb-lane-label-width` | `140px` | Lane label width |
| `--mkb-dur`, `--mkb-dur-move` | `150ms`, `180ms` | Transition and drop animation durations |
| `--mkb-ease` | `cubic-bezier(0.2, 0, 0, 1)` | Easing |
| `--mkb-focus-ring` | accent at 35% | Focus outline |

`--mkb-info` is not defined in the tokens file. Its default comes from the
components.

## Dark theme

The library does not switch themes by itself. Define the tokens for your dark
theme under the selector your application uses, for example:

```css
html[data-theme='dark'] {
  --mkb-surface: #0e1116;
  --mkb-column-bg: #14171d;
  --mkb-card-bg: #1b1f27;
  --mkb-foreground: #e6e8ee;
}
```

## Styling card blocks

Card styling belongs in CSS, not in the board configuration. Each block
rendered by a declarative card receives stable classes that form the styling
contract:

| Class | Applied to |
|---|---|
| `mkb-block` | Every block |
| `mkb-block-<type>` | Blocks of a type, for example `mkb-block-date` |
| `mkb-variant-<variant>` | Blocks with a `variant`, for example `mkb-variant-title` |
| `mkb-tone-<tone>` | Blocks with a tone |
| `mkb-row-<align>`, `mkb-row-wrap` | `row` blocks with `align` other than `start`, or with `wrap` |

The `class` option of a block adds your own classes. The components use
Angular's emulated view encapsulation, so the rules for these classes must be
in a global stylesheet, not in a component stylesheet.

```json
{ "type": "text", "field": "code", "variant": "caption", "class": "ticket-code" }
```

```css
/* global stylesheet */
.ticket-code .mkb-text {
  font-family: monospace;
}
```

The `tone` option is part of the configuration because it carries meaning, not
only appearance.
