# database

A `database` block renders a live table of the page it lives on's direct
sub-pages — the "child pages become rows" pattern from Notion's linked
databases, without a separately stored schema.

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

**Board view.** One column per choice of a Select property, in the order
the choices first appear across the pages (a property with no options of its
own offers the shared preset), then any value a page holds that is no longer
a choice, then "No value". `boardUtils.ts` holds the pure parts (columns,
card text, the optimistic overlay `withPendingValues`);
`movePageToColumn.ts` saves a move (create the property if the page has
none, then set it) and only ever hands the confirmed result back, so a
failure leaves the screen's data as it was. `DatabaseBoardView` shows the
move at once through the pending values and removes them when the save ends.
Dragging uses `@dnd-kit/core` with the pointer and keyboard sensors; the
keyboard sensor takes its positions from `boardKeyboard.ts` (the nearest
column on the screen in the arrow's direction, so it works mirrored in
Arabic) and scrolls instantly, because the default smooth scroll was still
moving when a quick Space press dropped the card. Every card also has a
"Move to…" menu, because drag-only interaction is not accessible, and
`boardAnnouncements.ts` gives the screen reader text for pick-up, "over",
drop and cancel.

**Placing a card inside its column.** The order is the pages' own order
(`Page.order` among the block's sub-pages): a second, per-view list would
have to be kept in step with it, so there is none. Dropping a card on another
card of its column, or choosing "Move up" / "Move down" in its menu, calls the
page store's `movePage` with an index, so the sidebar and an unsorted table
list the rows the same way. Cards are `useSortable` items (one
`SortableContext` per column) and the column is still a plain droppable, so
`DatabaseBoardView` resolves every drop target to its column with
`findDropColumn`. `dropIndexWithinColumn` turns "next to that card" into the
index `movePage` expects among **all** rows, so rows a filter hides keep their
place around the card. Moving down puts the card after the one it passed and
moving up before it, as dragging in a list does. The reorder is drawn at once
through `reorderPages` (the same arithmetic as the API) and removed when the
save ends; if the store says it failed the card goes back with a message. A
menu move is also written to a visually hidden `<output>` so a screen reader
hears the new position; a drag has dnd-kit's own announcements, which say the
position when the card is over a card of its own column. The keyboard
sensor's getter (`createBoardKeyboardCoordinates`) steps card by card with Up
and Down and column by column with Left and Right.

Dropping a card in **another** column still saves only the value: the card
takes the place that page order gives it, because choosing a position in a
column that is not the card's own would need two saves (value, then order)
that can half-fail. Use "Move up" / "Move down" afterwards.

**Sorting.** A board view uses the view's `sort` (the same stored field a
table uses, but each view has its own). `BoardSortControl` picks the property
and the direction, `resolveBoardSort` ignores a sort on a column that no
longer exists (the setting is kept, as in the table), and the cards of every
column are sorted with `sortPagesByColumn`, so cards with no value stay last
in either direction. While a sort is on, the sort decides the order: the
cards no longer shift to make room, dropping on a card of the same column
changes nothing, Up and Down do nothing during a keyboard drag, the menu has
no "Move up" / "Move down", and a line under the settings says why. Choose
"Page order" to place cards by hand again. Sorting is by property only (not by
page title), like the table.

**Creating a choice.** The last tile of the board, "New choice", opens a small
form. The names (several can be typed, separated by commas, as in the property
editor) go through `planNewChoices`: empty, already a choice (any case) or past
the 20-choice limit are refused with a message tied to the field. Saving calls
`addSelectOptionsToPages(pageIds, key, names)`, one call for all rows (not one
per row): every Select property with that key keeps its own choices (the
shared preset when it had none) and gains the new ones at the end, including
the rows a filter hides. A property that did not have the choice never shows
a stray value, because a card's value is shown whether or not its property
lists it. A page that gets the property later starts with all the board's
choices (`optionsForNewProperty`). If rows had different choice lists, the
board's columns are their union in first-seen order, so a new choice can show
before a choice that only some other row had. The Select property itself
still has to exist: add that column in a table view first.

**Calendar view.** Pages on a month grid, each on the day of one Date
property (`dateKey`; empty means the first date property, and a key that is no
longer a date column falls back to it, as the board's does). `calendarUtils.ts`
holds the pure parts: `buildCalendarMonth` places the pages (only a real
`YYYY-MM-DD` counts, so a damaged value is "no date"; pages dated in other
months are counted, not drawn), `splitDayPages` keeps three chips per day,
`dateFromDropId` reads a drop target as a date, no date (the tray) or nothing,
and `nextFocusDate` is the ARIA grid's key map (it follows the screen, so
Right is the day before in Arabic). The grid itself comes from `lib/calendar.ts`
(`buildMonthGrid`, `firstWeekday`, `weekdayName`, `shiftDateKey`, ...); no date
maths lives here and no key is built with `toISOString()`. The "previous ·
month · next" row is the shared `components/CalendarMonthNav`, also used by the
sidebar's daily-notes calendar.

A date is saved with `savePropertyValue.ts`, the flow `movePageToColumn` used to
own: create the property when the page has none, set it, and hand local state
only what the API confirmed (so a failure leaves it as it was and the caller
shows the message). The calendar draws a change at once through
`withPendingValues(properties, key, pending, "date")` and drops the pending
value when the save ends. A page gets another date three ways: dragging a chip
by its handle (`useDraggable`; days and the "No date" tray are the droppables),
the keyboard sensor (`calendarKeyboard.ts`: an arrow moves the chip to the
neighbouring droppable on the screen, Down from the last row reaches the tray),
and the chip's menu (`CalendarPageMenu`: "Change date…", which opens
`ChangeDateDialog` with the browser's date field, and "Clear date"). The
screen reader hears dnd-kit's announcements (`calendarAnnouncements.ts`) for
a drag and a hidden `<output>` for a menu change or a created page.

The month is a `<table role="grid">` (`.oxlintrc.json` allows that one role on a
table). A day (`CalendarDayCell`) is a droppable, focusable cell and the only
tab stop of the grid; the controls inside it (drag handle, link, menu, "+",
"+N more") are `tabindex="-1"` except in the day that has focus, so Tab visits
the day and then its controls and leaves the grid in one press. Keys pressed
inside a control belong to it. An empty day is one big "add a page" button (it
shows on hover, focus and touch screens); a day with pages keeps a small "+" in
its corner so a stray click does not create a page. "+N more" opens
`DayPagesDialog`, a native `<dialog>` with every page of the day, because the
project has no popover primitive. The month on screen is local state; nothing
about it is stored. Only one page is added at a time (`adding`): the add buttons
wait, and a page that is not yet in the list the add started from is drawn on the
day it was added to, so it never shows in the tray while its date is saving. The
month scrolls sideways inside its own box below 36 rem.

**Gallery view.** Every row as a card in a grid
(`grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]`, one column on a phone).
`GalleryCard` is a real `Link` (`viewTransition`), so a click, a middle click
and Tab behave as for any page link; it shows the cover (`coverBackground`),
icon, title and the chosen properties as chips. The chips come from
`buildCardDetails` in `boardUtils.ts` (the same function the board uses, so
both write a property as "Owner: Sara" and leave empty values out). The view's
`filters` and `sort` are its own (`filterPages`, `sortPagesByColumn`,
`resolveBoardSort`); with no sort the cards follow page order. `visibleProperties`
holds at most three names (`MAX_GALLERY_PROPERTIES`): `resolveGalleryProperties`
skips a name whose column is gone (it is not deleted, so it comes back with the
column) and `toggleGalleryProperty` refuses a fourth. The menu that picks them is
`CardPropertiesMenu`, shared with the board (no limit there). The last tile adds
a page through the block's `onAddPage`, one at a time, and a failure shows a
message. When printing, the filter, sort and properties controls and the add
tile are hidden. A gallery has no drag and drop, so there is nothing to
announce beyond what the links say.

**Table summary row.** `TableAggregates` is the table's `<tfoot>`: the number of rows
on screen and, under each column, a native `<select>` of the summaries that fit the
column's type (`aggregatesForType`). The numbers come from `aggregate(values, kind)`
in `tableUtils.ts` over the rows after filters and sort (`columnValues`), so they
follow the filters. The choice is the view's `aggregates` map (column name to kind);
`effectiveAggregate` shows a stored kind that does not fit the column's type as none
without deleting it, and `readDatabaseContent` drops an unknown kind on its own. The
group headers already showed their row counts before this row existed. There are no
per-group summaries, no summary for dates or the Name column, and no formulas.

**Multi-select and URL columns.** A property's `value` can be a `string[]` (multi-select),
so nothing in the database code reads it as a string without asking. `singleValue` in
`tableUtils.ts` gives the one value a sort or a group needs (the first choice of a
multi-select), `matchesFilter` tests an array choice by choice, and `isEmptyPropertyValue`
and `formatPropertyValue` (`src/lib/properties.ts`) are the only places that decide "empty" and
"how it is written", for the table summary, the board and the gallery alike. A multi-select
offers the property's own choices, or the shared preset when it has none
(`getMultiSelectOptions`); a stored choice that is no longer offered is dropped on read
(`normalizeMultiValue`), not shown as a dangling chip. A URL is stored normalised
(`normalizeWebUrl` in `src/lib/url.ts`: `http:` or `https:` only, at most 2048 characters),
checked again in `updatePropertyValue` and again when drawn, and a cell and a group header
show only its host (`getUrlHost`). The summary row of both types offers none, count and empty.

**Relation columns.** A relation's value is a list of page ids, read with `readRelationIds` and
named with `resolveRelation` (`src/lib/relations.ts`); only live pages are in the page store, so a
page in the trash and one deleted for good look the same and are shown as "Page not available".
Sorting and grouping must not see ids, so a view reads `usePropertiesForSorting(properties)`
(each relation becomes its first page's title) for those two steps and the raw properties for
filtering, where the filter's value is a page id. Cards name pages through `usePageTitleOf`. Saving
goes through `updatePropertyValue`, which cleans the list and writes the `Link` edges in the same
step, so do not write a relation value any other way.

**Not built (yet):** a week or day layout, times and
ranges on the calendar, moving a chip to a different month by dragging,
creating the Date property from the calendar, hiding, reordering and resizing
columns (`4.5`), choosing the position of a card dropped in another column,
renaming, recolouring, reordering or deleting a choice, and creating the Select
property from the board.
