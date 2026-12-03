# Data model and views

Part of the [database feature](../README.md).

**No shared schema exists.** `PageProperty` records are created
independently per page (see `api/pageProperties.ts` — each one has its own
`pageId`, there's no `Database { propertyDefs: [...] }` table tying a set
of pages to a shared set of columns). Rather than adding one — a real
architectural change, with migration and consistency implications — the
table's columns are **derived**: the union of every distinct property key
found across the current sub-pages, computed fresh on every render
(`deriveTableColumns` in `tableUtils.ts`). This is a genuine trade-off, not
a hidden shortcut — it's called out in the top-level README's Known
Limitations, and it means:

- Two sub-pages can technically have the same property key with two
  different types; whichever one is encountered first wins for that
  column, and this isn't reconciled or validated
- A newly added column needs at least one row to exist first
  (`addPropertyToPages` needs somewhere to put the new property) — the "+
  Add column" control is disabled on an empty table for exactly this
  reason, not left silently broken

**Avoiding N+1.** A table of _N_ rows needing each row's properties would
naively be _N_ separate fetches. `pageProperties.ts` gained
`getPropertiesForPages(pageIds)`, a single bulk read the mock API layer
filters server-side-style — the same shape a real backend's bulk endpoint
would have. `addPropertyToPages` mirrors this for writes: adding a column
creates the property on every current row in one call, not one round trip
per row.

**`DatabaseBlockView` vs. `TableView`.** The block wrapper owns data
(reads `pagesById` from the store for rows, fetches properties, computes
columns) and the stored views, and knows nothing about how a view renders
the rows. `TableView` owns rendering and interaction (inline editing, add
row/column) and knows nothing about where its data or its settings came
from: filters, sort and grouping arrive as props with one
`onSettingsChange` callback. This split exists specifically so a future
`BoardView`/`CalendarView` can sit next to `TableView` behind the same data
layer, rather than needing their own parallel fetch-and-derive logic. The
board (`DatabaseBoardView`) is that second view, the calendar
(`DatabaseCalendarView`) the third and the gallery (`DatabaseGalleryView`) the
fourth: each receives the same pages, properties and derived columns and draws
them its own way (cards in columns, chips on a month, or a grid of cards).

**Views are stored in the block.** The block's `content` holds
`{ views: DatabaseView[], activeViewId }` next to any keys the views do not
own (the seed's `viewType`, for one). A view is `{ id, name, type, filters,
sort, groupKey, boardGroupKey, visibleProperties, dateKey }`; `type` is
`"table"`, `"board"`, `"calendar"` or `"gallery"` (`VIEW_TYPES` in
`viewConfig.ts`). A table uses `sort` and `groupKey`, a board uses
`boardGroupKey`, `visibleProperties` and `sort`, a calendar uses `dateKey`, a
gallery uses `visibleProperties` and `sort`, and all use `filters`. `viewConfig.ts` is pure: `readDatabaseContent` validates
with zod and repairs instead of failing (a block with no views gets one
default table view, a damaged view is dropped, a damaged filter inside a
good view is dropped on its own), and the add / duplicate / rename / delete
helpers return new content without touching the old. `DatabaseBlockView`
passes the changed part to `onChange`; `BlockRow` merges it into the block
and saves it through `updateBlockContent`, so a view change is debounced
(600 ms) like typing and is not part of the undo history. Nothing is stored
twice: the rows, the columns and the group headings are still computed.

- **Stale columns are kept, not erased.** A column can disappear (its last
  row is deleted). A filter, sort or grouping on it is ignored by the table
  and keeps working if the column comes back; the filter stays visible in
  the filter row, so it can be removed.
- **An unnamed view is shown under the name of its type** ("Table"); new
  views are "Table 2", "Table 3"..., a copy is "Table copy". Deleting a view
  asks first and never removes the last one.
- **`ViewTabs`** is a `tablist` (roving tabindex, arrow keys that follow the
  writing direction, Home / End, the view activates on focus) whose tab
  panel holds the active view. Renaming happens in a small form beside the
  tabs instead of inside a tab, so the tablist only ever contains tabs.

**A caught bug in sorting:** the first version of descending sort did
`[...ascending].reverse()`, which correctly reverses real values but also
drags pages with no value for that column from the bottom (correct) to the
top (wrong). Fixed by partitioning valued/unvalued pages before sorting
instead of reversing the whole result — see `sortPagesByColumn` and its
tests.
