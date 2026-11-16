---
source: notion
size: M
depends-on: []
---

# More database views: list and timeline

## Goal

A database block can also be shown as a compact **list** and as a **timeline** (rows as bars on a date axis), next to the existing table, board, calendar and gallery.

## Parts, in build order

1. `01-list-view.md`: a dense one-line-per-row view.
2. `02-timeline-view.md`: rows with a start and an end date as horizontal bars.

## Decisions shared by all parts

- **Views are data.** `VIEW_TYPES` in `src/features/database/viewConfig.ts` is `["table", "board", "calendar", "gallery"]`, and `VIEW_TYPE_LABEL_KEYS` is typed `satisfies Record<DatabaseViewType, MessageKey>`, so adding a type forces every switch to be updated by the compiler. Follow that: add the type, then fix every compile error.
- **Per-view settings** live on `DatabaseView` (already holds `filters`, `sort`, `groupKey`, `visibleProperties`, `dateKey`). Add only the fields a new view needs (`endDateKey` for the timeline). The zod parser in the same file must accept stored blocks without the new fields.
- **Reuse the shared helpers:** `filterPages`, `sortPagesByColumn`, `groupPagesByColumn` in `tableUtils.ts`, and the card-properties menu (`CardPropertiesMenu.tsx`) for list rows.
- **Same sibling pattern as the gallery and calendar views:** one view component in `src/features/database/components/`, pure helpers and keyboard and announcement files next to it (`galleryUtils.ts`, `calendarKeyboard.ts`, `calendarAnnouncements.ts` are the model).
- **Accessibility:** every view is keyboard operable and announces moves and selections through the existing announcement helpers; no view relies on drag alone.
- **Phone:** the timeline scrolls horizontally inside its own container, never the page.

## Skills and agents

- Read before UI work: impeccable `shape` for the timeline, then impeccable; emil `animation-performance` for the timeline scroll and any bar drag; emil `mobile-native` for touch.
- Review after each part: `/review`, `test-writer`, impeccable `audit` and `harden` (many rows, no dates, Arabic mirrored axis).

## Out of scope

- Drag to resize bars in the first version of the timeline (read-only dates, edit through the row's page).
- Dependencies between rows, zoom levels other than week and month.
