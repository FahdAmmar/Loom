---
source: notion
size: L
depends-on: [database-more-views/01-list-view.md]
---

# Part 2: timeline view

## Goal

See rows with a start and an end date as bars on a date axis, to plan work over weeks and months.

## Behavior

- "Add view" offers **Timeline**. The view settings pick the **start** date property (`dateKey`) and an optional **end** date property (`endDateKey`); without an end date a row is a one-day marker. With no date property it shows a prompt to add one.
- Axis: week or month scale (switch in the toolbar), "Today" button scrolls to the current date and a vertical line marks it. Rows are listed on the left (icon and title, truncated), bars on the right.
- Bars show the title when wide enough; hovering or focusing shows start, end and duration. Rows with no start date go to a "No date" group at the bottom.
- Click a bar opens the page. Keyboard: arrows move between rows and bars, Enter opens, `T` jumps to today. Moves and focus are announced through an announcements helper like `calendarAnnouncements.ts`.
- Performance: only rows and day columns near the viewport are rendered (`useNearViewport`-style approach); 500 rows stay smooth.
- Phone: the left column stays pinned, the axis scrolls horizontally inside the view. RTL: the axis runs right to left. Dark mode: bar colors come from tokens and have 3:1 contrast against the background.

## Implementation

- **Files:** `viewConfig.ts` (`"timeline"` type, `endDateKey: string` on `DatabaseView` with `""` as default, parser accepts old blocks), new `components/DatabaseTimelineView.tsx`, `TimelineBar.tsx`, `timelineUtils.ts`, `timelineKeyboard.ts`, `timelineAnnouncements.ts`.
- **Logic first:** `timelineUtils.ts`: `computeTimelineRange(pages, startKey, endKey, today)`, `barGeometry(row, range, scale)` returns offset and length in day units, `bucketNoDate`. Uses `lib/dateKey.ts` and `lib/calendar.ts` for date math (check their real exports before use). Pure and tested first.
- **Data:** only the two optional view fields above.
- **Text:** `view.timeline`, `timeline.startDate`, `timeline.endDate`, `timeline.today`, `timeline.noDate`, `timeline.pickDate`, `timeline.scaleWeek`, `timeline.scaleMonth`, `timeline.range`.
- **Dependencies:** none.

## Tests

- Unit: geometry for one-day, multi-day, reversed (end before start is treated as one day) and open ranges; no-date bucket; range padding.
- Component: render with fixtures, empty state, keyboard, "Today".
- End-to-end: none.

## Acceptance criteria

- [ ] A database with start and end dates shows bars at the right place and length.
- [ ] Reversed or missing end dates never throw or draw negative widths.
- [ ] 500 rows scroll without long tasks; no horizontal page scroll on a phone.
- [ ] Works in Arabic and in both themes.

## Out of scope

- Dragging or resizing bars; dependencies between rows.
