import { describe, expect, it } from "vitest";

import {
  buildMonthGrid,
  dateFromKey,
  daysInMonth,
  firstWeekday,
  formatDateKey,
  monthTitle,
  shiftDateKey,
  shiftDateKeyByMonths,
  shiftMonth,
  toDateKey,
  weekBounds,
  weekdayName,
  weekdayOrder,
} from "@/lib/calendar";

describe("buildMonthGrid", () => {
  it("pads the first week to the chosen week start (Sunday)", () => {
    // 1 Oct 2026 is a Thursday.
    const weeks = buildMonthGrid(2026, 9, 0);
    expect(weeks[0].slice(0, 4)).toEqual([null, null, null, null]);
    expect(weeks[0][4]).toEqual({ dateKey: "2026-10-01", day: 1 });
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it("respects a Saturday week start", () => {
    // Thursday sits 5 cells after Saturday.
    const weeks = buildMonthGrid(2026, 9, 6);
    expect(weeks[0].slice(0, 5)).toEqual([null, null, null, null, null]);
    expect(weeks[0][5]?.day).toBe(1);
  });

  it("contains every day exactly once, including leap-year February", () => {
    const days = buildMonthGrid(2028, 1, 1)
      .flat()
      .filter((c) => c !== null)
      .map((c) => c!.day);
    expect(days).toEqual(Array.from({ length: 29 }, (_, i) => i + 1));
  });
});

describe("helpers", () => {
  it("formats date keys with zero padding", () => {
    expect(toDateKey(2026, 0, 5)).toBe("2026-01-05");
  });

  it("wraps months across years in both directions", () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, monthIndex: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, monthIndex: 11 });
  });

  it("returns a valid weekday for known locales", () => {
    for (const locale of ["en", "ar"]) {
      const day = firstWeekday(locale);
      expect(day).toBeGreaterThanOrEqual(0);
      expect(day).toBeLessThanOrEqual(6);
    }
  });
});

describe("weekday and month names", () => {
  it("lists the weekdays starting from the week start", () => {
    expect(weekdayOrder(0)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(weekdayOrder(6)).toEqual([6, 0, 1, 2, 3, 4, 5]);
    expect(weekdayOrder(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });

  it("names a weekday by its number (0 = Sunday) in the locale", () => {
    expect(weekdayName(0, "en", "long")).toBe("Sunday");
    expect(weekdayName(6, "en", "short")).toBe("Sat");
    expect(weekdayName(1, "ar", "long")).toBe("الاثنين");
  });

  it("titles a month with its year", () => {
    expect(monthTitle(2026, 9, "en")).toBe("October 2026");
  });

  it("counts the days of a month, including a leap February", () => {
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(daysInMonth(2028, 1)).toBe(29);
    expect(daysInMonth(2026, 9)).toBe(31);
  });
});

describe("date keys", () => {
  it("reads a key as a local date, also for years below 100", () => {
    const date = dateFromKey("2026-10-05");
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 9, 5]);
    expect(dateFromKey("0050-03-04").getFullYear()).toBe(50);
  });

  it("writes a key as a date the way the locale does", () => {
    expect(formatDateKey("2026-10-05", "en")).toBe("Monday, October 5, 2026");
    expect(formatDateKey("2026-10-05", "en", "medium")).toBe("Oct 5, 2026");
  });

  it("moves by days across month, year and leap-day ends", () => {
    expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDateKey("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftDateKey("2028-03-01", -1)).toBe("2028-02-29");
    expect(shiftDateKey("2026-10-05", 7)).toBe("2026-10-12");
    expect(shiftDateKey("2026-10-05", 0)).toBe("2026-10-05");
  });

  it("moves by months and keeps the day, or the last day of a shorter month", () => {
    expect(shiftDateKeyByMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(shiftDateKeyByMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(shiftDateKeyByMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(shiftDateKeyByMonths("2026-03-31", -1)).toBe("2026-02-28");
  });

  it("finds the week of a day for each week start", () => {
    // 1 Oct 2026 is a Thursday.
    expect(weekBounds("2026-10-01", 0)).toEqual({ start: "2026-09-27", end: "2026-10-03" });
    expect(weekBounds("2026-10-01", 1)).toEqual({ start: "2026-09-28", end: "2026-10-04" });
    expect(weekBounds("2026-10-01", 6)).toEqual({ start: "2026-09-26", end: "2026-10-02" });
  });

  it("treats the first day of a week as a week of its own start", () => {
    expect(weekBounds("2026-09-27", 0)).toEqual({ start: "2026-09-27", end: "2026-10-03" });
  });
});
