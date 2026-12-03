# Columns, summaries and what is not built

Part of the [database feature](../README.md).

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
