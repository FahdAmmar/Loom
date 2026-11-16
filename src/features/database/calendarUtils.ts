import type { DerivedColumn } from "@/features/database/tableUtils";
import { buildMonthGrid, shiftDateKey, shiftDateKeyByMonths, weekBounds } from "@/lib/calendar";
import { isValidDateKey } from "@/lib/dateKey";
import type { Page, PageProperty } from "@/types/entities";

/** A day with more pages than this shows the first ones and "+N more". */
export const CHIPS_PER_DAY = 3;

/** One day of the month grid and the pages scheduled on it, in page order. */
export interface CalendarDay {
  dateKey: string;
  day: number;
  pages: Page[];
}

export type CalendarWeek = (CalendarDay | null)[];

export interface CalendarMonth {
  weeks: CalendarWeek[];
  /** Pages with no date, or one that is not a real "YYYY-MM-DD" date. */
  undated: Page[];
  /** Pages scheduled in some other month, which this month does not show. */
  elsewhere: number;
}

/** A calendar can only be placed by a date property, so only those are offered. */
export function dateColumns(columns: DerivedColumn[]): DerivedColumn[] {
  return columns.filter((column) => column.type === "date");
}

/**
 * The property a calendar places pages by. A stored key that no longer names a date column (the
 * column disappeared, or was never chosen) falls back to the first date column; `""` if none.
 */
export function resolveCalendarKey(storedKey: string, columns: DerivedColumn[]): string {
  const candidates = dateColumns(columns);
  if (candidates.some((column) => column.key === storedKey)) return storedKey;
  return candidates[0]?.key ?? "";
}

/** The date each page holds for `key`; a missing or invalid value counts as no date. */
export function pageDateKeys(properties: PageProperty[], key: string): Map<string, string> {
  const dates = new Map<string, string>();
  for (const property of properties) {
    if (property.key === key && property.type === "date" && isValidDateKey(property.value)) {
      dates.set(property.pageId, property.value);
    }
  }
  return dates;
}

/**
 * Places `pages` on the days of one month. Within a day, and in the tray of pages with no date, they
 * keep the order they came in. A page dated in another month is counted but not shown.
 */
export function buildCalendarMonth(
  pages: Page[],
  properties: PageProperty[],
  key: string,
  year: number,
  monthIndex: number,
  weekStart: number,
): CalendarMonth {
  const dates = pageDateKeys(properties, key);
  const pagesByDay = new Map<string, Page[]>();
  const undated: Page[] = [];
  let elsewhere = 0;

  const grid = buildMonthGrid(year, monthIndex, weekStart);
  const monthDays = new Set(grid.flat().flatMap((cell) => (cell ? [cell.dateKey] : [])));

  for (const page of pages) {
    const dateKey = dates.get(page.id);
    if (dateKey === undefined) undated.push(page);
    else if (monthDays.has(dateKey))
      pagesByDay.set(dateKey, [...(pagesByDay.get(dateKey) ?? []), page]);
    else elsewhere += 1;
  }

  const weeks = grid.map((week) =>
    week.map((cell) =>
      cell
        ? { dateKey: cell.dateKey, day: cell.day, pages: pagesByDay.get(cell.dateKey) ?? [] }
        : null,
    ),
  );
  return { weeks, undated, elsewhere };
}

/** The pages a day draws as chips, and how many more are behind "+N more". */
export function splitDayPages(
  pages: Page[],
  limit = CHIPS_PER_DAY,
): { shown: Page[]; hiddenCount: number } {
  if (pages.length <= limit) return { shown: pages, hiddenCount: 0 };
  return { shown: pages.slice(0, limit), hiddenCount: pages.length - limit };
}

const DAY_ID_PREFIX = "calendar-day:";
/** Drop target of the "No date" tray: a page dropped there loses its date. */
export const NO_DATE_DROP_ID = "calendar-no-date";

export function calendarDayId(dateKey: string): string {
  return `${DAY_ID_PREFIX}${dateKey}`;
}

/**
 * What a drop target means for a page's date: a date key (a day), `null` (the tray: no date), or
 * `undefined` when the target is neither (another chip, or nothing).
 */
export function dateFromDropId(
  id: string | number | null | undefined,
): string | null | undefined {
  if (id === null || id === undefined) return undefined;
  if (id === NO_DATE_DROP_ID) return null;
  const text = String(id);
  if (!text.startsWith(DAY_ID_PREFIX)) return undefined;
  const dateKey = text.slice(DAY_ID_PREFIX.length);
  return isValidDateKey(dateKey) ? dateKey : undefined;
}

export type FocusKey =
  "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End" | "PageUp" | "PageDown";

export function isFocusKey(key: string): key is FocusKey {
  return (
    key === "ArrowLeft" ||
    key === "ArrowRight" ||
    key === "ArrowUp" ||
    key === "ArrowDown" ||
    key === "Home" ||
    key === "End" ||
    key === "PageUp" ||
    key === "PageDown"
  );
}

/**
 * The day that gets focus after `key` on `dateKey`, as in the ARIA grid pattern. Left and right
 * follow the screen, so in a right-to-left calendar "right" is the day before. Arrows and page keys
 * may leave the month (the calendar then shows the month they land in); Home and End stay in it.
 */
export function nextFocusDate(
  dateKey: string,
  key: FocusKey,
  options: { weekStart: number; isRtl: boolean },
): string {
  const rightStep = options.isRtl ? -1 : 1;
  switch (key) {
    case "ArrowRight":
      return shiftDateKey(dateKey, rightStep);
    case "ArrowLeft":
      return shiftDateKey(dateKey, -rightStep);
    case "ArrowDown":
      return shiftDateKey(dateKey, 7);
    case "ArrowUp":
      return shiftDateKey(dateKey, -7);
    case "PageDown":
      return shiftDateKeyByMonths(dateKey, 1);
    case "PageUp":
      return shiftDateKeyByMonths(dateKey, -1);
    case "Home":
      return clampToMonthOf(dateKey, weekBounds(dateKey, options.weekStart).start);
    case "End":
      return clampToMonthOf(dateKey, weekBounds(dateKey, options.weekStart).end);
  }
}

/** `candidate`, or the nearest day of the month of `anchor` when it falls outside it. */
function clampToMonthOf(anchor: string, candidate: string): string {
  const month = anchor.slice(0, 7);
  if (candidate.startsWith(month)) return candidate;
  if (candidate < anchor) return `${month}-01`;
  // The last day: step back from the first of the next month.
  return shiftDateKey(shiftDateKeyByMonths(`${month}-01`, 1), -1);
}
