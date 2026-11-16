# editor

**Implemented (Phase 3):**

- `Editor` / `BlockList` / `BlockRow` — the block tree for a page. Blocks are
  a flat, ordered array per page (grouped into runs for rendering, never
  stored nested except for genuine parent/child cases like Toggle)
- 12 block types: paragraph, heading 1–3, bulleted/numbered/checklist,
  quote, callout, code, divider, image (URL-based), table, toggle
- `BlockTextEditor` — one Tiptap instance per text-bearing block (bold,
  italic, underline, strike, inline code, with built-in markdown shortcuts
  like `**bold**`); each block owns its own tiny instance rather than the
  whole page being one big document. The instance is only created when a
  block is first edited (see "Text blocks: an editor only when needed")
- Slash command menu (`/`) — filtered by what you type after it, positioned
  at the text cursor via Tiptap's `coordsAtPos`
- Enter creates the next block (list types continue as the same list type);
  Backspace on an empty block deletes it and refocuses the previous one;
  Arrow Up/Down move between blocks at their start/end
- Move up/down and delete via a hover-revealed rail (no drag-and-drop —
  see the top-level README's scope note)
- Autosave: optimistic + debounced (600ms) per block, with a **flush on
  navigation** so an edit made just before leaving the page isn't lost —
  this was a real bug caught and fixed during this phase, not a
  hypothetical one
- `useEditorStore` fully implemented (was a skeleton through Phase 1–2)

**Since this list was written:** drag-and-drop reordering (see Phase 8
below), image upload (as a data URI — no backend needed), file
attachments, and richer tables have all landed; this paragraph is left
as the record of what Phase 4 deferred, not of what's missing now.

**Implemented (Phase 4):**

- `nodes/pageLinkNode.ts` — a custom Tiptap atom node for `[[wikilinks]]`.
  Renders as a clickable chip; round-trips through stored HTML via
  `data-page-id`. The chip's label is a snapshot of the target page's title
  _at insertion time_, not a live lookup — a `NodeView` that subscribes to
  the page store would be the "always correct by construction" fix, but
  that's a bigger structural change than a rename needs. Fixed more simply
  instead: `api/pages.ts` `renamePage` walks every `Link` whose
  `targetPageId` is the page being renamed and rewrites that chip's stored
  text in place (`lib/blocks.ts` `updateWikilinkTitlesInHtml`), so the
  fully-navigable app never has a stale chip on screen even though the
  underlying representation still isn't a live reference
- Trigger detection reuses the same `onUpdate`-text-inspection technique as
  the slash menu (not Tiptap's official Suggestion/Mention extensions) —
  one less API surface to wire up, and `[[` can trigger anywhere in a
  block's text, not just at the start, unlike `/`
- Clicking a chip navigates via `editorProps.handleClickOn` — a plain click
  inside a contentEditable region normally just moves the cursor, so this is
  the specific hook that intercepts clicks landing on the node itself
- Link extraction happens against plain stored HTML (`extractPageLinkIdsFromHtml`
  in `lib/blocks.ts`), not Tiptap's JSON — keeps `useEditorStore`'s save
  flow decoupled from ProseMirror's document shape entirely

**Implemented (Phase 7):**

- Reading width: the editor body and `PageHeader` now share a `max-w-3xl`
  wrapper, so lines don't stretch full-width on a wide monitor — matches the
  brief's explicit "content width" requirement, which had been missed since
  Phase 3
- `BlockRow`'s `blocksById` subscription narrowed from the whole map to a
  single derived boolean (`hasChildren`, only computed for toggle blocks) —
  Zustand skips re-rendering a component when a selector's return value is
  unchanged, so this stops _every_ block on a page from re-rendering on
  every keystroke typed into any one of them. `BlockRow` and `ListRunItem`
  are also wrapped in `memo` as a second line of defense, since unrelated
  block objects keep the same reference across an edit to a different block
- `BlockList`'s `getOrderedBlocks`/`groupIntoRuns` pass is now `useMemo`'d
  against `blocksById` — the same O(n log n) re-scan doesn't need to happen
  on a re-render triggered by something other than this page's own blocks
  changing
- Dropdown menus (the block's `···` menu) now animate in/out via plain CSS
  keyframes keyed on Radix's `data-state` attribute — no `tailwindcss-animate`
  dependency needed; Radix's own `Presence` component already keeps the
  content mounted for the duration of a running exit animation
- Page-to-page navigation (clicking a `[[wikilink]]` chip, moving between
  blocks) uses React Router 8's built-in `viewTransition` option, which
  wraps the update in the native View Transitions API when the browser
  supports it — a soft cross-fade instead of an instant swap, with zero
  animation library and a clean no-op fallback where unsupported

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

## Formatting toolbar

`SelectionToolbar` (`components/SelectionToolbar.tsx`) is Tiptap's
`BubbleMenu`, mounted once per `BlockTextEditor`. It appears over a text
selection with bold / italic / underline / strikethrough / code and a
link button — the marks were always there (StarterKit ships them, and
the keyboard shortcuts worked), but nothing on screen said so.

- Buttons `preventDefault` on `mousedown` so clicking one doesn't collapse
  the selection or steal focus from the editor.
- The link button swaps the toolbar for a small inline input. What's typed
  goes through `normalizeLinkUrl` (`lib/url.ts`): a bare `example.com`
  becomes `https://example.com/`; anything that isn't `http`, `https` or
  `mailto` (`javascript:`, `data:`, `file:` …) is refused, since the value
  ends up in an `<a href>` inside stored HTML.
- The menu is portalled to `document.body` so a block's own overflow can
  never clip it.
- `@tiptap/extension-bubble-menu` is declared as a direct dependency: it is
  only an _optional_ dependency of `@tiptap/react`, so relying on it being
  there transitively would be fragile. The redundant explicit
  `@tiptap/extension-underline` was dropped at the same time — StarterKit v3
  already includes it (it was registering `underline` twice).

## Tables

A table is still `{ rows: string[][] }` — the shape the plain-text search,
the markdown export and the template preview already read — with two
optional extras: `colWidths` (pixels per column) and `merges`
(`{ row, col, rowSpan, colSpan }` rectangles). All the logic lives in
`lib/table.ts` as pure functions (insert / delete a row or column, merge,
split, resize) and is what the tests cover; `TableBlockView` is a thin
shell over it.

- **Toolbar** (shown on hover or focus, acts on the last-focused cell):
  insert row above/below, insert column left/right, delete row/column,
  merge with the cell to the right / below, split a merged cell.
- **Merging** stores the joined text in the merge's top-left "anchor" cell
  and leaves every other covered cell as `""`, so code that knows nothing
  about merges still sees sensible text. Merges can grow step by step;
  merging across the edge of an existing merge is refused rather than
  slicing it, while one fully inside the new rectangle is absorbed.
- **Insert/delete adjust merges**: inserting inside a merge grows it,
  inserting before pushes it along, deleting shrinks it (dropping it at 1×1),
  and deleting a merge's anchor line hands its text to the next line.
  The last remaining row and column can't be deleted.
- **Resizing**: drag the edge of a column, or focus its handle and use ←/→
  (16px steps). Widths are clamped to 64–640px. The first resize measures
  the columns as rendered so the others don't jump.
- **Known limitation:** the markdown export has no syntax for merged cells,
  so a merged cell exports its text in the anchor cell and blanks for the
  rest, and column widths aren't exported at all.

## Interface language

All text the editor shows — toolbar and menu labels, `aria-label`s, placeholders, toasts — comes from
`src/i18n` through `useT()`. Data defined outside components stores a dictionary key, not text:
`SlashCommandDef.labelKey` is a `MessageKey`, and the table toolbar's actions are keys too, translated
where they render.

- **Slash menu search** (`filterSlashCommands`): the visible name is matched in the interface language with
  the shared Arabic-aware normaliser, so `/جدول` finds the table block. The English `keywords` stay as
  aliases, so `/h1` and `/todo` work in Arabic as well. Keywords are deliberately not translated.
- **Table toolbar in RTL**: the table mirrors, so the two arrows that point along a row flip with it
  (`mirrorInRtl`) and the Arabic labels say "before" / "after" the column instead of "left" / "right".
- **Starter content follows the language when it is created:** `SlashCommandDef.emptyContent(t)` receives
  the translate function, so a board inserted from the slash menu gets "To Do / Doing / Done" or the Arabic
  names, and a column added with the board's `+` button is called "New column" / "عمود جديد". The text is
  then stored like any user text: it does not change when the language is switched later, and boards
  created before this change keep their English titles.
- **Placeholders:** the empty-paragraph hint, the heading, quote and callout placeholders, and the name
  announced for an empty block ("Block content") are dictionary keys (`TextBlockView`'s `PLACEHOLDERS`
  holds keys, not text).
- `src/i18n/hardcodedStrings.test.ts` fails when English text is hard-coded in JSX, in `toast()`, in a
  `label:` / `placeholder:` / `aria-label:` property or in a constant named like `PLACEHOLDERS`; see
  `docs/CHANGELOG.md` for the rules.

## Checklist items: due date and priority

A checklist item (`ListItemView`, only when `block.type === "checklist"`) shows `TaskMetaControls` after its
text: a native date field and a priority menu. The values are stored on the block's content
(`{ html, checked, due?, priority? }`) through `applyTaskMeta` in `src/lib/tasks.ts`, which deletes a key
when it is cleared instead of storing `null`; typing keeps them because every text edit merges
`{ ...block.content, html }`. The controls are hidden until hover or focus while both values are empty
(always visible on touch screens) and wrap under the text on a narrow screen. A stored value that is not a
real `YYYY-MM-DD` date or a priority from 1 to 3 is ignored when read. The same controls appear on the
Tasks page; saving a page as a template removes the due dates (`api/templates.ts`).

## Find and replace in a page

`⌘/Ctrl + F` opens `FindBar` while a page is on screen (`useFindInPage` tells `useFindStore` which page that is; on other screens the browser's own find keeps working). Everything is computed from the **blocks**, not from the DOM:

- `src/lib/findInPage.ts` turns each block into its "find text" (`htmlToFindText`: one character per ProseMirror position, a wikilink chip is one atom, code is its source), lists blocks in reading order and returns `{ blockId, start, end, occurrence }` matches through the Arabic-aware folding in `normalizeText.ts`. `useFindInPage` recomputes the list whenever the blocks or the query change, and scrolls to the active match only when the query, an option or the position changes, never while a block is edited.
- **Highlighting:** the `SearchHighlight` extension (one per text editor, configured with its `blockId`) draws `.find-match` / `.find-match-active` decorations from the store; `findTextOffsets.ts` maps find-text offsets to document positions. The code block draws its matches on a layer behind the syntax-coloured text (`splitAtRanges`). Nothing is written into the stored text.
- **Replace** (`findActions.ts`): `replaceInPage.ts` rewrites each affected block on a headless Tiptap document (`HtmlReplacer`), so formatting is kept and the replacement is always plain text; code blocks are replaced in the source string. The new content goes through `updateBlockContent` and is recorded as **one** `editorHistory` step (`history.replace` / `history.replaceAll`). Mounted editors follow: `BlockTextEditor` remembers the last HTML it produced and swaps its document (`replaceEditorContent`) when the `html` prop becomes something else, which also resets that block's own typing undo.
- **Why the store keeps unsaved text:** the editor now reads `html` back from the store, so `useEditorStore` must never hold older text than the editor shows. It numbers every edit and ignores an API copy of a block (save response, reload after adding a block, move) while that block has edits not yet saved (`keepUnsavedContent`).
- Not searched: table cells, board cards and math blocks. Undoing a replace restores whole blocks, so text typed into one of them in between is lost.

## Text blocks: an editor only when needed

A Tiptap editor per block was the largest cost of a long page (500 blocks mounted 520 editors). The three views that show block text (`TextBlockView`, `ListItemView`, `ToggleBlockView`) now render `LazyBlockText`, which draws the stored text as plain markup and creates the `BlockTextEditor` only when somebody needs to edit it. Once created, the editor stays until the page closes, because its caret and undo history belong to it.

- **`StaticBlockText`** shows `toStaticBlockHtml(html)` (`src/lib/staticBlockHtml.ts`: `sanitizeRichText`, then the shape the editor draws, i.e. bare text wrapped in `<p>`, an empty paragraph given a `<br>`, no whitespace between paragraphs). It carries the editor's classes, `role="textbox"`, `dir="auto"` and the heading role and level, so the swap does not move the page: 52 blocks of every text type were compared before and after the swap at desktop and phone width, in LTR and RTL, with no shift. The text box rules Tiptap injects are mirrored in `.block-text-static` (`src/index.css`).
- **What starts an editor:** a click (the caret lands where the person clicked, through `posAtCoords`; a click that ends a text selection does not), keyboard focus (Tab) and Enter or Space on the text. It runs inside the event with `flushSync` and `initialFocus`, so the editor has focus before the gesture ends, which iOS needs to open its keyboard (not tested on a device).
- **Focus by block id keeps working** (Enter to create a block, arrow keys, "continue writing", find-in-page): a block without an editor registers a focus callback in `useEditorFocus` that mounts the editor with the caret at the end; the editor replaces it when it exists.
- **Wikilink chips** in static text are opened by event delegation (`data-page-link`), to the same address as in the editor (`pageLinkPath`).
- **Find in page** draws its highlights with an editor extension, so a block that has a match is given an editor, without taking focus, when it is on or near the screen (`useNearViewport`, 400 px margin) and at once when it holds the current match. The editor stays after the search is closed.
- **Accessible name:** `blockTextAttributes` is the one place that decides the attributes of the text element for both the editor and the static text. A heading is named by its own text and has an `aria-label` only while empty; every other block is a text box, which is never named by its content, so it always has one (its placeholder while empty, "Block content" otherwise). This also fixed an axe failure (`aria-input-field-name`) that the live editor had.
- Not covered: the static text has no selection toolbar and cannot be pasted into until it becomes an editor (a click does that); a Tab stop is still one per block, as before.

## Table-of-contents block and the code block's options

**Table of contents (`"toc"`).** `TocBlockView` stores nothing (`content: {}`): it
derives its list from the page's headings with `getOutline` on every render, the
same function the "On this page" panel uses, so it can never be stale. The list
itself (`OutlineList`: indentation, `aria-current`, smooth scroll or instant under
`prefers-reduced-motion`) is shared by `PageOutline` and the block. The Markdown
export leaves the block out; the HTML export passes `tocAsList` to `pageToMarkdown`
and gets a nested list of the headings. There is no depth setting.

**Code block.** The content is `{ code, language, showLineNumbers?, wrap? }` and the
view always sends all of it (the store replaces content; `BlockRow` merges). Wrap is
on unless `wrap === false`. Three things must stay true or the layers drift apart:

- The textarea, the highlighted layer and the line-number gutter share `TEXT_METRICS`
  (font, size, `leading-normal`, vertical padding).
- A hidden copy of the text (the highlighted layer, or an invisible plain one) sets
  the block's height, and the textarea fills it (`h-full`). There is no manual resize:
  one used to keep a stale height after an option changed.
- Layers are `overflow-hidden` only while lines wrap. A clipped layer does not widen
  its grid column, so unwrapped code could never scroll sideways.

With line numbers on, lines do not wrap (wrapped lines would break "one number per
line"); the gutter sits outside the scrolling area so it stays put. Languages live in
`CODE_LANGUAGES` (`lib/highlightCode.ts`), each a lazy import; a test highlights a
sample in every one of them, so a wrong import path fails.

**Heading links (`[[Page#Heading]]`).** After `[[Page#` the menu lists that page's
headings (`suggestHeadings`, folded like titles, so `cafe` finds `Café`); Enter inserts a
chip "↗ Page › Heading", Escape deletes the `#part` and brings the page list back. A
page whose own title contains the typed text (`C# notes`) keeps the page list, and
`findLinkTargetPage` picks the page for `[[Get#` (an exact title or alias first, else
the first match). The page's headings come from `usePageHeadings`: the open page is read
from the editor store when the menu opens (it holds edits that are not saved yet, and
reading it without subscribing keeps every block editor from re-rendering), any other
page through `listBlocks`.

- The chip has two optional attrs, `blockId` and `heading` (a snapshot of the text, like
  `title`). They are stored as `data-target-block` and `data-heading`. The name is not
  `data-block-id` on purpose: `findBlockElement` looks up `[data-block-id]`, and a chip
  above its own heading would be found first.
- Clicking a chip goes to `pageLinkPath(pageId, blockId)`, i.e. `?block=<id>`. `Editor`
  mounts `useScrollToBlock`: once the page's blocks are loaded it scrolls to the block
  and sets `data-flash` for 1.5 s (CSS `block-flash`; nothing at all under
  `prefers-reduced-motion`, only the scroll). It acts once per navigation
  (`location.key`), so opening the same link again scrolls again, and it marks a
  navigation as handled only inside the animation frame, so StrictMode's double effect
  cannot swallow it. A block that is not on the page leaves the scroll alone and shows the
  `wikilink.targetMissing` toast.
- `lib/blocks.ts` matches chips with `TAG_ATTRIBUTES`, which skips quoted values: a
  heading called `a > b` used to be able to end the tag early and make
  `updateWikilinkTitlesInHtml` cut the markup. `updateWikilinkTitlesInHtml` keeps the
  heading when a page is renamed, and now escapes the new title.
- Markdown: export writes `[[Title#Heading]]`; import treats it as a link to `Title`
  (a page whose own title contains `#` wins). The heading cannot be turned into a block
  id there, because the target page's blocks do not exist yet.

**Block links (`[[Page^text]]`, "Copy link to block").** A link to any block, not only a
heading. It reuses everything above: the same chip, `?block=<id>`, scroll and flash.

- **Two ways in.** Typing `^` after the page name turns the menu into that page's blocks
  (`suggestBlocks`: reading order, the whole text is searched, the row shows the first 60
  characters, at most 8 rows, blocks with no text are left out). The block menu's **Copy
  link to block** puts the chip on the clipboard as HTML and `[[Title^blockId]]` as text
  (`copyRichText`, which falls back to the text alone), so pasting into the editor
  inserts a chip and pasting into a text field gives the wikilink. `splitWikilinkQuery`
  now splits at the first `#` or `^`; a page whose title contains either keeps the page
  list. `usePageBlocks` and `usePageHeadings` share one loader, `usePageBlockMap`.
- **One more attr.** `blockLink` (`data-block-link`) marks a link to a block that is not a
  heading. `heading` stays the label snapshot for both (a heading's text or the first
  words of the block, from `blockLinkLabel`; a block with no text is named by its type).
  The flag is what lets Markdown export write `[[Title^blockId]]` instead of `#`.
- **A gone block shows on the chip.** `useMissingBlockTargets` (mounted by `Editor`)
  lists the blocks that chips on the page point at and checks them: the open page against
  the editor store (re-checked 400 ms after the last change, so deleting a block or undoing
  it is noticed), other pages through `listBlocks` once per visit. The ids travel in
  `MissingBlockLinksContext`. A live chip gets the `page-link-chip--missing` class and a
  hint through the `MissingLinkTarget` plugin (a decoration, nothing is written into the
  document); a block drawn without an editor gets the same through `markMissingLinkTargets`.
  The chip still opens the page, so it has degraded to a page link, and undoing the delete
  restores it. This covers heading links too.
- Markdown: export writes `[[Title^blockId]]`. Import (`api/markdownImport.ts`) turns it
  back into a chip when the block exists on that page (`resolveBlock`), otherwise into a
  link to the page. Pasting Markdown into a block has no block lookup, so a pasted
  `[[Title^id]]` becomes a link to the page. `extractWikilinkTitles` counts it as `Title`.

**Page embeds (`![[Page]]`, `![[Page#Heading]]`, the "Embed page" slash command).** Shows
another page, or one heading section of it, read-only inside the page being edited. Block
type `pageEmbed`, content `{ pageId, headingBlockId? }`.

- **Two ways in.** Typing `![[` reuses the `[[` menu (`BlockTextEditor`, trigger
  `/(!?)\[\[([^[\]]*)$/`): pick a page, then optionally `#` and a heading; the block step
  (`^`) is off in embed mode. On an empty block the block turns into the embed
  (`changeBlockType`), otherwise an embed is created after it. The slash command makes an
  empty embed that shows `PageEmbedPicker` (page, then "Whole page" or a heading).
- **Pure logic in `lib/embeds.ts`.** `readPageEmbedContent` (a damaged `headingBlockId`
  gives `null`, it is never widened to the whole page), `getEmbeddedBlocks` (reading order;
  a heading section runs to the next heading of the same or a higher level; `null` when the
  heading is gone), `getEmbeddedNesting`, `getEmbedBlocker` and `getLinkedPageIds`.
- **No cycles, bounded depth.** `getEmbedBlocker(ancestors, target)` gets the chain of pages
  on the way down to the embed (the page being edited first). A target already in the chain
  is a cycle ("A page cannot show itself"); with `MAX_EMBED_DEPTH` (2) embeds above it, the
  target is a link instead of content. The chain is built while rendering, nothing is stored.
- **An embed is a link.** `getLinkedPageIds(block)` is the single place that says which
  pages a block links to (chips and embeds); the editor store, `pageVersions` and
  `markdownImport` use it, so backlinks and the graph include embeds without a new table.
- **Read-only, sanitized rendering.** `EmbeddedBlockList` draws text through
  `toStaticBlockHtml` (the same sanitizer as every static block) and `markMissingLinkTargets`,
  math through `renderMath` (KaTeX, DOMPurify). Embedded blocks carry no `data-block-id`, so
  scrolling, the outline and the flash never find a copy. A chip inside an embed opens its
  page from one delegated click handler. Images, files, videos, boards, databases and the
  table of contents say "shown on the original page only".
- **Cost.** `useNearViewport` loads a source only when the embed is near the screen (and
  keeps it afterwards). At most `MAX_EMBEDDED_BLOCKS` (200) blocks are drawn, with a note,
  and the list sits in an `ErrorBoundary` so a damaged source cannot take the page down.
  A long source is clipped with "Show more". The source is read when the embed mounts, not
  subscribed to: reopen the page to see later edits made elsewhere.
- **States.** Skeleton, "This page is not available" (deleted or in the trash, because the
  store holds live pages only), cycle, too deep (a link), heading missing, empty page.
- Markdown: export writes `![[Title]]`, or `![[Title#Heading]]` when the heading's block is among
  the exported blocks (the ZIP of all pages; `createEmbedTargetLabeler`).
  Import turns a line that is only `![[Title]]` into an embed when the page exists (the
  exact title wins over the `#`/`^` split, so `![[C# Notes]]` is not page "C"); a heading part
  imports as the whole page. The split-pane preview shows a placeholder note.

Not built: a chip's accessible name is its text and chips cannot be focused with the
keyboard, a new tab keeps the path and drops `?block=`, a block inside a collapsed toggle
cannot be reached, and the label is a snapshot (a block whose text changed keeps the old
words; the id is what the link follows).

Not built for embeds: images, files, videos, boards, databases and the table of contents are
not drawn inside an embed; an embed cannot be edited in place (use Open); it does not follow
edits made elsewhere until the page is reopened; the clip height and the depth of 2 are
fixed; a section embed written to a single-page Markdown export loses its heading (only
`![[Title]]` is written there); and a heading embed read from Markdown becomes a whole-page
embed. Nothing here was tried with a screen reader or in Firefox and Safari.
