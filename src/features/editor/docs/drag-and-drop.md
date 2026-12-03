# Drag and drop

Part of the [editor feature](../README.md).

**Implemented (later addition): block drag-and-drop.**

One `DndContext` lives at the top of `Editor.tsx`, wrapping the whole page's
block tree; each `BlockList` (there's one per page, plus one more per
expanded toggle, since toggle children render via a nested `BlockList`)
contributes its own `SortableContext` scoped to just its own blocks. A
block only ever reorders among its own siblings — a top-level block among
other top-level blocks, a toggle's children among each other — dragging
never moves a block into a different parent. That's a deliberate scope cut,
not a limitation of `@dnd-kit`: re-parenting a block via drag (e.g. into or
out of a toggle) raises questions a simple brief doesn't answer (does the
rest of the toggle's content move with it? does dropping "near" a toggle
mean before it or inside it?) that the page tree's equivalent feature
answers by being a strictly two-level structure. Blocks aren't.

The drag handle is a separate small grip icon, not the whole block/card
surface — same reasoning as the board's cards: the block's own
`BlockTextEditor` needs the row to stay normally clickable for editing, so
`{...listeners}` lives only on the handle, not on any element a click
should just edit text on.

`api/blocks.ts` `reorderBlock` and `lib/utils.ts` `arrayMove` share the
exact index convention `@dnd-kit/sortable`'s own `arrayMove` uses (the
target's raw index in the _current_ list, not adjusted for which side of
it the drag started from) — worth calling out because `api/pages.ts`
`movePage` deliberately does _not_ use this convention (see that file's
doc comment for why: a page can change parents mid-drag, a block never
does, and that difference is what makes the simpler convention insufficient
there).

**Implemented (later addition): keyboard support for every drag surface.**
All three drag-and-drop contexts (blocks here, the board, and the page
tree in `features/workspace/`) originally shipped with `PointerSensor`
only — mouse/touch-operable, with no keyboard path at all. Added
`KeyboardSensor` + `sortableKeyboardCoordinates` to all three: Tab to a
grip handle, Space/Enter to pick up, arrow keys to move, Space/Enter to
drop, Escape to cancel — `@dnd-kit`'s own standard interaction, not
something hand-rolled here.

Two real bugs surfaced while verifying this, neither one hypothetical:

- Every grip handle was `opacity-0 group-hover:opacity-100` — invisible
  until moused over, with nothing making it appear on keyboard focus. A
  keyboard user could still technically operate it (focus doesn't require
  visibility), but couldn't see what they were about to grab. Fixed by
  adding `focus-visible:opacity-100` alongside the hover state on every
  handle.
- The page tree's drop-zone math (top/bottom quarter reorders, middle
  half nests — see the workspace README) is built on pointer position:
  where the dragged item's rect sits relative to the target's. A
  keyboard-driven drag doesn't produce that gradual sweep — dnd-kit snaps
  the active item's rect to align with whatever it's being compared
  against, which centers it almost exactly over the target. Feeding that
  into the same pointer-zone math landed in the "nest" zone on nearly
  every keyboard move: pressing ArrowUp once to reorder a page actually
  re-parented it instead. Confirmed via an actual keyboard-only drag in a
  real browser, not just read from the code. Fixed by branching on
  `event.activatorEvent instanceof KeyboardEvent` — a keyboard drag always
  reorders as a sibling; nesting via keyboard isn't supported by this
  simpler tree yet, and says so in the code rather than silently
  misbehaving.

**Implemented (later addition): real image upload.** `ImageBlockView`'s
edit form now offers both an "Upload a file" button and the original
paste-a-URL input, not a replacement of one by the other. An uploaded file
is read via `FileReader.readAsDataURL` and stored as a `data:` URI directly
in the block's `content.url` — the same field a pasted URL already used, so
no schema change — since there's no backend to actually upload to. Capped
at 1.5MB per file: the data-URI encoding itself adds ~33% overhead on top
of the original file size, and everything shares one `localStorage` quota
(commonly ~5MB per origin) with every other page's content, so one large
image could otherwise crowd out a meaningful fraction of it.

**Implemented (later addition): heading accessibility.** heading1/2/3 are
Tiptap "paragraph" nodes wearing Tailwind classes (`text-2xl font-bold`
etc.), not real `<h1>`-`<h6>` elements — `Heading` is disabled in
`StarterKit.configure` since each block is its own independent Tiptap
document with no concept of "this document's h1 vs h2." Without something
conveying heading semantics, a screen reader had no way to navigate the
page by heading at all. `BlockTextEditor` now sets `role="heading"` +
`aria-level` on the contenteditable element itself, kept in sync via
`editor.setOptions()` in a `useEffect` (not a dependency array on
`useEditor` — that would recreate the whole ProseMirror instance on every
heading-level change, dropping cursor position and undo history for no
reason).

Found and fixed a second, pre-existing bug while verifying this:
`aria-label` was set unconditionally to the placeholder text (e.g.
`"Heading 1"`) on every block, at all times — not just while empty.
`aria-label` always wins over an element's actual text content when
computing its accessible name, so a screen reader would have announced the
placeholder forever, never the real content, for every block type
(paragraphs included, not just headings) — this wasn't specific to the
heading fix, just surfaced while testing it. Fixed by only setting
`aria-label` while the block is actually empty.

One honest limitation, not papered over: Chromium exposes a
`contenteditable` element's text via the accessibility node's `value`
field, not `name`, once it also carries an ARIA role — confirmed via
`page.accessibility.snapshot()` during testing (level and structure come
through correctly; the exact "name vs. value" split for an editable
heading is a genuinely unsettled pattern across screen readers, not a
gap specific to this implementation).
