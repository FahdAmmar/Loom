---
source: notion
size: S
depends-on: []
---

# Part 1: list view

## Goal

See a database as a clean list: icon, title and a few chosen properties on one line per row, good for long databases and for phones.

## Behavior

- "Add view" offers **List** (`ViewTabs.tsx`). Rows show the page icon, the title, and the properties chosen in the card-properties menu (`visibleProperties`), right-aligned on wide screens and wrapped under the title on phones.
- Filters, sort and grouping behave as in the table view; groups are collapsible headers with a count.
- Clicking a row opens the page; Enter does the same from the keyboard; arrows move between rows.
- States: no rows shows the same empty state as the table; no matching rows after a filter shows "No results" with "Clear filters".
- RTL mirrors the layout; long titles truncate to one line with the full title in a tooltip.

## Implementation

- **Files:** `src/features/database/viewConfig.ts` (`"list"` in `VIEW_TYPES` and `VIEW_TYPE_LABEL_KEYS`), new `components/DatabaseListView.tsx`, `listUtils.ts`, `listKeyboard.ts`; wire in `DatabaseBlockView.tsx` and `ViewTabs.tsx`.
- **Data:** no new fields; the list reuses `groupKey` and `visibleProperties`.
- **Logic first:** `listUtils.ts` builds the visible rows from `filterPages`, `sortPagesByColumn`, `groupPagesByColumn`. Pure and tested first.
- **Text:** `view.list`, `list.empty`, `list.noResults`.
- **Dependencies:** none.

## Tests

- Unit: `listUtils.test.ts` (filter, sort, group, hidden properties), `viewConfig.test.ts` (parses a stored block without the new view).
- Component: `DatabaseListView.test.tsx` (render, open row, keyboard, empty states).
- End-to-end: none.

## Acceptance criteria

- [ ] A third view named "List" can be added, renamed, deleted and survives reload.
- [ ] Filter, sort and group work as in the table.
- [ ] Usable at 390px width with no horizontal page scroll; mirrored in Arabic.

## Out of scope

- Inline editing of properties from the list.
