# Interaction and accessibility

The board supports drag and drop at four levels: cards, columns, lanes and card
entries. Each level has its own drag context, so a gesture on one level never
starts a drag on another. Every drag and every keyboard move goes through the
same core commands and rule checks.

## What can be dragged

| Level | Enabled by | Drag starts from |
|---|---|---|
| Card | Always, unless the board is read-only | The whole card, or only its handle when `card.dragHandle` is `true` |
| Column | `reorderable: true` on a static column axis without `sortGroups` | The handle (⠿) in the column header |
| Lane | `reorderable: true` on a static lane axis without `sortGroups` | The handle (⠿) in the lane header |
| Entry | The `reorder` or `move-across` capability of an `items` block | The handle (⠿) of the entry |

A drag never starts from an interactive element. Presses on `button`,
`a[href]`, `input`, `select`, `textarea` and `[contenteditable="true"]` are
ignored, and so is any element marked with the `data-mkb-no-drag` attribute.
Use that attribute on interactive content inside custom card templates.

On touch devices, a card drag starts after a 250 ms press, so that scrolling
keeps working. With a mouse, it starts immediately.

## During a drag

- The preview shows the complete element: a whole column with its cards, a
  whole lane row, or a card with all its blocks.
- The original element stays in place as the placeholder, so the layout does
  not jump.
- Card drop targets are checked with `canMove`, and entry drop targets with
  `canMoveEntry`. A cell that the rules reject does not accept the card, and
  releasing it there returns the card to its origin.
- If the move is still rejected when it is committed, for example by a
  `before:move` listener, the board stays unchanged and `(moveRejected)` is
  emitted with the reason.
- Pressing Escape cancels the drag. The board stays unchanged and
  `(dragCanceled)` is emitted.
- Animations follow the `prefers-reduced-motion` setting.

When filters hide some items, the drop position is converted from the visible
list to the full cell order, so hidden items keep their relative position.

## Keyboard

Cards are focusable. When a card has focus:

| Keys | Action |
|---|---|
| Arrow keys | Move the focus to the neighboring card. |
| Enter | Activate the card (selects it and emits `(itemClick)`). |
| Ctrl or Cmd + Enter, or + click | Toggle the card in the selection. |
| Ctrl or Cmd + Left or Right | Move the card to the previous or next column. |
| Ctrl or Cmd + Up or Down | Move the card up or down inside its cell. |
| Ctrl or Cmd + Shift + Up or Down | Move the card to the previous or next lane. |

On a reorderable axis, Ctrl or Cmd plus the arrow keys moves a focused column
header left or right, and a focused lane header up or down. With the `reorder`
capability, Ctrl or Cmd plus Up or Down moves a focused entry inside its card.
Focus stays on the moved element.

The context menu opens with the browser's context menu event, for example a
right click, when the board has `itemActions`. Escape closes it and returns the
focus to the card.

## Accessibility

- Cells are exposed as `listbox` elements and cards as `option` elements, with
  the selection state.
- Moves made with the keyboard, and rejected moves, are announced through a
  polite `aria-live` region.
- Drag handles are hidden from assistive technology, because every drag has a
  keyboard equivalent.

The texts of announcements and of built-in states (loading, empty, error) are
currently fixed in Brazilian Portuguese. See [Limitations](../README.md#limitations).
