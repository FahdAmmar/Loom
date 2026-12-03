# Board block

Part of the [editor feature](../README.md).

**Implemented (later addition): "board" block type.**

- A 13th block type — a small Kanban board embedded in a page. Content
  shape is `{ columns: BoardColumn[] }`, self-contained in one block like
  `table`'s `{ rows }`, not a separate set of tables
- `BoardBlockView.tsx` — columns and cards both drag-and-drop via
  `@dnd-kit/core` + `@dnd-kit/sortable`: reorder cards within a column,
  move them across columns, reorder columns themselves. `DragOverlay` gives
  the dragged card a proper floating preview instead of just hiding/showing
  the original in place
  - Cards have a dedicated small grip handle (visible on hover), not the
    whole card body — the title `<input>` already covers most of a card's
    width, so making the _entire_ card draggable directly conflicts with
    clicking in to edit text. Same pattern as the column header's handle
  - `PointerSensor` uses an 8px activation distance so clicking into a
    title input to edit it doesn't get misread as the start of a drag
  - An empty column is still droppable (`useSortable` on a
    `col-drop-<columnId>` id wrapping the card list) — otherwise a column
    with zero cards has nothing for `closestCorners` to detect a drop
    against
  - Per-card icon picker (curated emoji set via the existing
    `DropdownMenu`) and a per-column icon (e.g. "✅" on Done) — the brief
    asked for "more icons and organized," not just bare text rows
  - Column colors reuse the same gold/violet/mint rotation as tags
    (`lib/tagColors.ts`'s palette), not a new ad-hoc color set
- `lib/blocks.ts`'s `extractPlainText` extended to cover board content
  (column + card titles) — otherwise search silently couldn't find
  anything typed into a board, since it only recognized `html`/`code`/
  `rows`/`alt`+`caption` shapes before this
- **Bug found and fixed while building this** (pre-existing, not
  board-specific): `changeBlockType` didn't cancel a block's pending
  debounced `updateBlockContent` save before converting it. Typing
  `/board` (or any slash command) queues a 600ms-debounced content-only
  save on every keystroke; selecting the command converts the block
  correctly, but the _stale_ debounced save was still armed and fired
  ~600ms later, silently overwriting the new content (type stayed right,
  content reverted to the pre-conversion text) — reproducible on **every**
  slash-command conversion, not just board, whenever a command is picked
  within 600ms of the last keystroke (i.e., normal use). Fixed by clearing
  the pending save for that block id at the start of `changeBlockType`.
