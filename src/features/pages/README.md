# pages

**Implemented (Phase 2):**

- `PageTreeItem` — one recursive row: expand/collapse, navigate, hover-reveal
  add-subpage and the actions menu
- `PageHeader` — breadcrumbs (derived via `getAncestors`), inline-editable
  title, actions menu, save-status indicator (Phase 3)
- `PageActionsMenu` — shared add-subpage/delete + its confirmation dialog,
  used by both of the above so the logic exists once
- `PageTreeSkeleton` — loading placeholder

**Implemented (Phase 4):**

- `BacklinksPanel` — "linked from N pages," fetched once per page view via
  local state (read-only, single-consumer data doesn't need a global store).
  Nothing renders at all if there are zero backlinks, rather than showing an
  empty section

The `[[wikilink]]` chip itself — the trigger detection, suggestion menu, and
the Tiptap node that renders it — lives in `features/editor/`, since it's
fundamentally an editing-surface concern; this feature only consumes the
`Link` records it produces.

**Implemented (Phase 6):**

- `PageActionsMenu` gained two more items: favorite toggle and "Save as
  template" — favoriting also works from the sidebar's tree row for free,
  since the menu is shared
- `PageTags` — chips + an inline picker (find-or-create) under the title.
  Enter selects the first matching suggestion if there is one, otherwise
  creates a new tag — the picker deliberately stays open after each pick so
  adding several tags in one sitting doesn't mean reopening it each time
- `PageProperties` — text/number/date/select/checkbox rows under the tags.
  "Select" properties share one small preset option list rather than each
  property defining its own choices — the Phase 0 data model never gave
  `PageProperty` an options schema, and adding one felt like scope creep for
  what's meant to be a basic property editor

**Since this list was written:** drag-to-reorder pages (see the sidebar
section) and per-property option lists have both landed.

**Select options.** A `select` property can carry its own `options: string[]`
(`PageProperty.options`), typed as a comma-separated list when the property
is added and editable afterwards from the pencil next to it. Parsing lives in
`lib/properties.ts`: trimmed, empties and case-insensitive duplicates
dropped, at most 20 options of 40 characters. A property with no options of
its own still shows the old shared preset (Not started / In progress /
Published / Archived), so every existing property behaves exactly as before.
If a property's current value stops being one of its options after an edit,
it stays in the dropdown as an extra entry rather than silently vanishing.

**Tabs and split view (task 3.1).** `PageActionsMenu` gained "Open in new tab"
and, at 1024 px or wider, "Open in split view". `SplitPane` is the read-only
second pane: it loads the page's blocks once, renders `pageToMarkdown` through
`markdownToSafeHtml` (sanitized, links only with an explicit http, https or
mailto scheme) and offers "Open here" (swap with the main page) and close.
`PageRoute` lazy-loads it and keeps the same wrappers with or without it, so
the editor is not remounted. The tab bar itself is not here: it lives in
`layouts/TabBar.tsx`, with its logic in `lib/tabs.ts` and `stores/useTabsStore.ts`.
Page links in the tree, Favorites, Recent and the backlinks panel use
`hooks/tabLinkProps.ts` for the ⌘/Ctrl-click and middle-click behaviour.

**Implemented (word count):**

- `PageStats` — "Words: N · Reading time: about M min" under the page title.
  Derived on every change from the open page's blocks (`countPageWords` in
  `lib/stats.ts`, which uses `extractPlainText` and counts words with
  `Intl.Segmenter`), never stored, and computed from a `useDeferredValue` copy
  of the blocks so typing on a long page is never delayed. Code and math blocks
  are left out (source text, not prose). It shows nothing for an empty page,
  while the page is loading or while another page's blocks are still in the
  editor store, and it is hidden when printing.

**Implemented (aliases):**

- `PageAliases` — a row of chips under the tags: each alias has a remove button
  (24 px target) and "+ Alias" opens an input (Enter adds, Backspace on an empty
  input removes the last, Escape closes, blur saves a non-empty draft). Rules live in the
  pure `lib/aliases.ts` (`normalizeAliases`): trimmed, 1 to 80 characters, at most 10,
  and no duplicate of the page's own title or of another alias, compared with
  `normalizeForSearch` (case and diacritics ignored). A broken rule shows an inline
  message and nothing is saved; `api/pages.ts` `setPageAliases` re-checks and answers 400.
- Stored as the optional `Page.aliases`, so older data needs no migration; an empty list
  removes the field. `duplicatePage` copies it (it spreads the source page), and the backup
  schema accepts it (at most 10 entries of 80 characters, still optional).
- Where an alias is used: search (`buildSearchIndex` adds a title document per alias; the
  palette shows "Alias: JS"), the `[[` and `@` menu (`suggestWikilinkPages`, with the matched
  alias in muted text) and unlinked mentions (`api/links.ts`, aliases of 3+ characters).
  Two pages may share an alias; both are then offered.

**Not done (aliases):** aliases in Markdown front matter on export or import, aliases as
graph labels, and an alias in the page-title tab or breadcrumb.
