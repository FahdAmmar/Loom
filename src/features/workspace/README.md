# workspace

**Implemented (Phase 2):** `PageTree` — the sidebar's page tree. Reads
`pagesById` from `usePageStore` and derives the nested tree at render time
via `lib/tree.ts` (never stored nested). Handles its own loading skeleton,
error, and empty states; "+ New page" creates a root-level page.

**Implemented (Phase 6):**

- `FavoritesList` — flat list of favorited pages (not nested), hidden
  entirely when there are none. Favoriting itself happens from
  `PageActionsMenu` in `features/pages/`, shared with the tree row and the
  page header
- `RecentsList` — recently visited pages, sourced from `usePageStore`'s
  persisted `recentPageIds`, recorded by `PageRoute` on every successful
  page load

**Implemented (later addition): drag-and-drop, replacing the "still ahead"
note this used to end on.**

The tree is flattened once per render (`lib/tree.ts` `flattenVisibleTree`
— collapsed branches are left out entirely, not just hidden) into the one
flat array `@dnd-kit/sortable`'s `SortableContext` needs. Dropping a page
is a single gesture that means one of two things depending on _where_
within the target row it lands:

- top or bottom quarter of the row → reorder as a sibling, before/after it
- middle half → nest as a new child of that row

The zone is computed from `active.rect.current.translated` vs. `over.rect`
in `onDragEnd`, not from a second UI control — a real page tree is
expected to support both reordering and re-parenting off one drag.
`api/pages.ts` `movePage` does the actual mutation and rejects (via
`ApiError`) dropping a page inside its own subtree; `lib/tree.ts`
`getDescendantIds` is checked client-side too, so a doomed drop never even
flashes into place before reverting.

Keyboard-operable too (`KeyboardSensor`, Tab → Space → arrows → Space) —
reordering only, not the pointer-position-based nesting zone above; see
the `editor` feature README for why that specific split exists and the
bug that surfaced while adding it.

**Implemented: the Home screen** (`/w/default`, `WorkspaceHome`). It replaces
the old "pick a page" screen. A single `h1` ("Home") with the long date in the
interface language, then:

- **Today** — one button that opens today's daily note, creating it when it
  does not exist yet (`getOrCreateTodayNote`; the page store is synced by hand,
  as `DailyNotesList` does). A failure shows a toast and re-enables the button.
- **Needs attention** (`HomeTasks`) — up to 5 open tasks that are overdue or due
  today, most urgent first (`pickAttentionTasks` in `lib/home.ts`, which reuses
  `bucketTask` and `compareTasks`). It has its own loading skeleton and error
  line, so a failed task load does not take the rest of the screen with it, and
  it is left out entirely when nothing needs attention.
- **Recent** and **Favorites** (`HomePageCard`) — up to 6 pages each, as links
  (modified clicks open a tab, like every page link). Trashed pages are skipped.
  "Edited 3 hours ago" comes from `formatRelativeTime` (`Intl.RelativeTimeFormat`,
  so it is in Arabic too). Empty sections are not drawn.
- **New page** and **Open graph** buttons. A workspace with no pages still shows
  the first-run screen ("Create your first page"), not the dashboard.

Nothing new is stored: every list is derived from `pagesById`, `recentPageIds` and
the tasks API on each render. The tab label, the browser title and the breadcrumb
root now say "Home" instead of "Workspace" (the sidebar's page-tree heading is
still "Workspace", which is what that list is).

**Still ahead (Home):** a "This week" strip, a way to hide or reorder sections,
and task completion from the card (open the page to tick a task for now). Checked
in Chromium (axe clean in light, dark and Arabic, 390 px wide without sideways
scroll); not tried in Firefox or Safari or with a screen reader.

**Still ahead:** a workspace switcher UI (single default workspace for
now).
