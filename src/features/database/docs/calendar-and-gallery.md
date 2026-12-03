# Calendar and gallery views

Part of the [database feature](../README.md).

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
