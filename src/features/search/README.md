# search

**Implemented (Phase 5):**

- `CommandPalette` — the `⌘K` / `Ctrl+K` surface. One unified, keyboard-navigable
  list: static actions (new page, open Graph, open Settings, toggle sidebar,
  toggle theme) plus live page search results, plus a synthetic "Create page
  '<query>'" entry when nothing matches exactly
- `lib/searchIndex.ts` — the pure search logic: `buildSearchIndex` indexes
  page titles, block content and tags, and `querySearchIndex` answers a query
  against it. A page is reported once, under its best match (title, then tag,
  then content), so a title match never also produces a content match. Block
  text comes from `lib/blocks.ts`'s `extractPlainText`, which pulls searchable
  text out of every block type regardless of its content shape (stripped
  HTML for text blocks, raw text for code, flattened cells for tables, alt
  text for images)
- `api/search.ts` — the async entry point. It keeps the index it built and
  reuses it until `mockDb.revision()` changes (every write bumps it), so typing
  in the palette no longer re-parses every block per keystroke. Pages in the
  Trash are never indexed
- `useGlobalShortcuts` — `⌘K` toggles the palette, `⌘N` creates a page from
  anywhere, `⌘S` is swallowed so the browser's native Save dialog doesn't
  interrupt typing (autosave already covers persistence, so there's nothing
  else for it to do)

**Architecture note:** `useSearchStore` shrank instead of growing this phase —
the original Phase 1 skeleton had `query` living in the store, but building
the real palette showed that only `isCommandPaletteOpen` is genuinely
cross-component (it has to open from the Topbar button _and_ a global
keyboard shortcut). The query text and results are local `useState` inside
`CommandPalette` — the same lesson Phase 4's `GraphView` already taught about
single-consumer, ephemeral UI state.

**Implemented (Phase 6):** the palette now shows recent pages (from
`usePageStore`'s persisted `recentPageIds`) whenever the query is empty,
instead of just the static action list.

**Tag search.** Typing a tag name now surfaces the pages carrying that tag;
a leading `#` (`#guide`) means "this is a tag". A page matches at most once,
in priority order title → tag → content, and results are listed in that same
order. A tag hit shows a tag icon and a "Tagged #name" line in the palette.
Tag matching is a substring check on folded text (no fuzzy matching on tag
names), so `#cafe` finds `Café` and `#مدرسه` finds `مَدرَسة`.

**Text folding.** Titles, block text, tag names and the query all go through
`lib/normalizeText.ts` before they are compared: lower-casing, Latin accents,
Arabic diacritics and tatweel, alef / alef-maksura / ta-marbuta spellings and
Arabic-Indic digits are folded together. Fuse searches the folded text and its
match offsets are mapped back to the original with `normalizeWithMap` +
`toOriginalRange`, so highlights land on the text as written. The map is built
only for the (at most 20) results returned, not for every indexed block. Fuse
runs with `ignoreLocation: true`; without it a word after roughly the first 35
characters of a block is not found. The `[[` / `@` page menu
(`editor/wikilinkSuggestions.ts`) and the Graph title filter use the same folding.
Not folded yet: hamza on waw/yeh and Persian letter variants.
