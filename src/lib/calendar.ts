export interface CalendarCell {
  /** "YYYY-MM-DD" in local time. */
  dateKey: string;
  day: number;
}

export type CalendarWeek = (CalendarCell | null)[];

export function toDateKey(year: number, monthIndex: number, day: number): string {
  const month = String(monthIndex + 1).padStart(2, "0");
  return `${year}-${month}-${String(day).padStart(2, "0")}`;
}

/** First day of the week as a JS weekday (0 = Sunday ... 6 = Saturday) for a locale. */
export function firstWeekday(locale: string): number {
  try {
    const info = (
      new Intl.Locale(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number } }
    ).getWeekInfo?.();
    // Intl numbers days 1 = Monday ... 7 = Sunday.
    if (info) return info.firstDay % 7;
  } catch {
    // Fall through to the language defaults.
  }
  return locale.startsWith("ar") ? 6 : 0;
}

/** Weeks of a month, padded with `null` so every week has seven cells. */
export function buildMonthGrid(
  year: number,
  monthIndex: number,
  weekStart: number,
): CalendarWeek[] {
  const lastDay = daysInMonth(year, monthIndex);
  const leading = (new Date(year, monthIndex, 1).getDay() - weekStart + 7) % 7;

  const cells: CalendarWeek = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= lastDay; day += 1) {
    cells.push({ dateKey: toDateKey(year, monthIndex, day), day });
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: CalendarWeek[] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Moves a (year, monthIndex) pair by whole months, wrapping the year. */
export function shiftMonth(year: number, monthIndex: number, delta: number) {
  const date = new Date(year, monthIndex + delta, 1);
  return { year: date.getFullYear(), monthIndex: date.getMonth() };
}

const DAYS_IN_WEEK = 7;
// 4 Jan 2026 is a Sunday; adding a weekday number (0 = Sunday) gives a date on that weekday.
const SUNDAY_BASE_DAY = 4;

/** The weekdays (0 = Sunday ... 6 = Saturday) in the order a week shows them, `weekStart` first. */
export function weekdayOrder(weekStart: number): number[] {
  return Array.from({ length: DAYS_IN_WEEK }, (_, i) => (weekStart + i) % DAYS_IN_WEEK);
}

export function weekdayName(
  weekday: number,
  locale: string,
  style: "narrow" | "short" | "long",
): string {
  const date = new Date(2026, 0, SUNDAY_BASE_DAY + weekday);
  return new Intl.DateTimeFormat(locale, { weekday: style }).format(date);
}

export function monthTitle(year: number, monthIndex: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
    new Date(year, monthIndex, 1),
  );
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/** The local date a "YYYY-MM-DD" key names (a valid key is assumed; see `isValidDateKey`). */
export function dateFromKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  // setFullYear (unlike the Date constructor) does not map years 0–99 to 1900–1999.
  const date = new Date(2000, 0, 1);
  date.setFullYear(year, month - 1, day);
  return date;
}

export function formatDateKey(
  dateKey: string,
  locale: string,
  dateStyle: "full" | "medium" = "full",
): string {
  return new Intl.DateTimeFormat(locale, { dateStyle }).format(dateFromKey(dateKey));
}

/** The key `days` days after (or before, when negative) `dateKey`, across month and year ends. */
export function shiftDateKey(dateKey: string, days: number): string {
  const date = dateFromKey(dateKey);
  date.setDate(date.getDate() + days);
  return toDateKey(date.getFullYear(), date.getMonth(), date.getDate());
}

/** The key `months` months away, on the same day of the month or the last day if it is shorter. */
export function shiftDateKeyByMonths(dateKey: string, months: number): string {
  const date = dateFromKey(dateKey);
  const target = shiftMonth(date.getFullYear(), date.getMonth(), months);
  const day = Math.min(date.getDate(), daysInMonth(target.year, target.monthIndex));
  return toDateKey(target.year, target.monthIndex, day);
}

/** First and last day of the week that holds `dateKey`, for a week that starts on `weekStart`. */
export function weekBounds(dateKey: string, weekStart: number): { start: string; end: string } {
  const offset = (dateFromKey(dateKey).getDay() - weekStart + DAYS_IN_WEEK) % DAYS_IN_WEEK;
  return {
    start: shiftDateKey(dateKey, -offset),
    end: shiftDateKey(dateKey, DAYS_IN_WEEK - 1 - offset),
  };
}
