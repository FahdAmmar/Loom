# Board view

Part of the [database feature](../README.md).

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
