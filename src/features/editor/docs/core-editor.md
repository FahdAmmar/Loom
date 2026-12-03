# Core editor (phases 3, 4 and 7)

Part of the [editor feature](../README.md).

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
