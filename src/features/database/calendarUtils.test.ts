import { describe, expect, it } from "vitest";

import { withPendingValues } from "@/features/database/boardUtils";
import {
  buildCalendarMonth,
  calendarDayId,
  CHIPS_PER_DAY,
  dateColumns,
  dateFromDropId,
  isFocusKey,
  nextFocusDate,
  NO_DATE_DROP_ID,
  pageDateKeys,
  resolveCalendarKey,
  splitDayPages,
} from "@/features/database/calendarUtils";
import { makePage, makeProperty } from "@/test/fixtures";

const a = makePage({ id: "a", title: "A" });
const b = makePage({ id: "b", title: "B" });
const c = makePage({ id: "c", title: "C" });

const due = (pageId: string, value: string | null) =>
  makeProperty({ id: `due-${pageId}`, pageId, key: "Due", type: "date", value });

/** The pages on each day of the month that have any, as "date: ids". */
function daysWithPages(month: ReturnType<typeof buildCalendarMonth>) {
  return month.weeks
    .flat()
    .flatMap((day) => (day && day.pages.length > 0 ? [day] : []))
    .map((day) => `${day.dateKey}: ${day.pages.map((page) => page.id).join(",")}`);
}

describe("dateColumns and resolveCalendarKey", () => {
  const columns = [
    { key: "Due", type: "date" as const },
    { key: "Status", type: "select" as const },
    { key: "Start", type: "date" as const },
  ];

  it("offers only date columns", () => {
    expect(dateColumns(columns).map((column) => column.key)).toEqual(["Due", "Start"]);
  });

  it("keeps a stored key that is still a date column", () => {
    expect(resolveCalendarKey("Start", columns)).toBe("Start");
  });

  it("falls back to the first date column when the stored key is gone or not a date", () => {
    expect(resolveCalendarKey("", columns)).toBe("Due");
    expect(resolveCalendarKey("Missing", columns)).toBe("Due");
    expect(resolveCalendarKey("Status", columns)).toBe("Due");
  });

  it("is empty when there is no date column", () => {
    expect(resolveCalendarKey("Due", [{ key: "Status", type: "select" }])).toBe("");
  });
});

describe("pageDateKeys", () => {
  it("keeps real dates only", () => {
    const dates = pageDateKeys(
      [
        due("a", "2026-10-05"),
        due("b", "2026-02-30"),
        due("c", "soon"),
        makeProperty({ pageId: "d", key: "Due", type: "date", value: null }),
        makeProperty({ pageId: "e", key: "Due", type: "date", value: 20261005 }),
      ],
      "Due",
    );

    expect([...dates]).toEqual([["a", "2026-10-05"]]);
  });

  it("ignores other keys and a property of the same key that is not a date", () => {
    const dates = pageDateKeys(
      [
        makeProperty({ pageId: "a", key: "Start", type: "date", value: "2026-10-05" }),
        makeProperty({ pageId: "b", key: "Due", type: "text", value: "2026-10-05" }),
      ],
      "Due",
    );

    expect(dates.size).toBe(0);
  });
});

describe("buildCalendarMonth", () => {
  it("puts each page on its day, in the order the pages came in", () => {
    const month = buildCalendarMonth(
      [a, b, c],
      [due("a", "2026-10-05"), due("b", "2026-10-05"), due("c", "2026-10-31")],
      "Due",
      2026,
      9,
      0,
    );

    expect(daysWithPages(month)).toEqual(["2026-10-05: a,b", "2026-10-31: c"]);
    expect(month.undated).toEqual([]);
    expect(month.elsewhere).toBe(0);
  });

  it("includes the first and the last day of the month", () => {
    const month = buildCalendarMonth(
      [a, b],
      [due("a", "2026-10-01"), due("b", "2026-10-31")],
      "Due",
      2026,
      9,
      0,
    );

    expect(daysWithPages(month)).toEqual(["2026-10-01: a", "2026-10-31: b"]);
  });

  it("counts a page dated in a neighbouring month instead of showing it", () => {
    const month = buildCalendarMonth(
      [a, b, c],
      [due("a", "2026-09-30"), due("b", "2026-11-01"), due("c", "2025-10-05")],
      "Due",
      2026,
      9,
      0,
    );

    expect(daysWithPages(month)).toEqual([]);
    expect(month.elsewhere).toBe(3);
    expect(month.undated).toEqual([]);
  });

  it("lists pages with no date, an empty date or a damaged one in the undated tray", () => {
    const month = buildCalendarMonth(
      [a, b, c],
      [due("a", null), due("b", "2026-13-01")],
      "Due",
      2026,
      9,
      0,
    );

    expect(month.undated.map((page) => page.id)).toEqual(["a", "b", "c"]);
    expect(daysWithPages(month)).toEqual([]);
  });

  it("builds a Sunday-first grid for one locale and a Saturday-first grid for another", () => {
    // 1 Oct 2026 is a Thursday: four blanks after Sunday, five after Saturday.
    const sunday = buildCalendarMonth([], [], "Due", 2026, 9, 0);
    const saturday = buildCalendarMonth([], [], "Due", 2026, 9, 6);

    expect(sunday.weeks[0].findIndex((day) => day !== null)).toBe(4);
    expect(saturday.weeks[0].findIndex((day) => day !== null)).toBe(5);
    expect(sunday.weeks[0][4]?.dateKey).toBe("2026-10-01");
    expect(saturday.weeks[0][5]?.dateKey).toBe("2026-10-01");
  });

  it("has every day of the month once, with the pages only on the day they are dated", () => {
    const month = buildCalendarMonth([a], [due("a", "2028-02-29")], "Due", 2028, 1, 1);
    const days = month.weeks.flat().flatMap((day) => (day ? [day] : []));

    expect(days.map((day) => day.day)).toEqual(Array.from({ length: 29 }, (_, i) => i + 1));
    expect(days.filter((day) => day.pages.length > 0).map((day) => day.dateKey)).toEqual([
      "2028-02-29",
    ]);
  });

  it("does not change the pages or properties it was given", () => {
    const pages = [a, b];
    const properties = [due("a", "2026-10-05")];

    buildCalendarMonth(pages, properties, "Due", 2026, 9, 0);

    expect(pages).toEqual([a, b]);
    expect(properties).toEqual([due("a", "2026-10-05")]);
  });
});

describe("splitDayPages", () => {
  const pages = ["1", "2", "3", "4", "5"].map((id) => makePage({ id }));

  it("shows every page up to the limit", () => {
    expect(splitDayPages(pages.slice(0, CHIPS_PER_DAY))).toEqual({
      shown: pages.slice(0, CHIPS_PER_DAY),
      hiddenCount: 0,
    });
    expect(splitDayPages([])).toEqual({ shown: [], hiddenCount: 0 });
  });

  it("hides the rest behind a count once there are more than three", () => {
    const { shown, hiddenCount } = splitDayPages(pages.slice(0, 4));

    expect(shown.map((page) => page.id)).toEqual(["1", "2", "3"]);
    expect(hiddenCount).toBe(1);
    expect(splitDayPages(pages).hiddenCount).toBe(2);
  });
});

describe("drop ids", () => {
  it("reads a day as its date key and the tray as no date", () => {
    expect(dateFromDropId(calendarDayId("2026-10-05"))).toBe("2026-10-05");
    expect(dateFromDropId(NO_DATE_DROP_ID)).toBeNull();
  });

  it("reads anything else (a chip, nothing, a damaged day) as no target", () => {
    expect(dateFromDropId("page-1")).toBeUndefined();
    expect(dateFromDropId(null)).toBeUndefined();
    expect(dateFromDropId(undefined)).toBeUndefined();
    expect(dateFromDropId(calendarDayId("2026-02-30"))).toBeUndefined();
    expect(dateFromDropId(7)).toBeUndefined();
  });
});

describe("withPendingValues for dates", () => {
  it("shows a date a page is moving to, with a date stand-in for a page that had none", () => {
    const shown = withPendingValues(
      [due("a", "2026-10-05")],
      "Due",
      { a: "2026-10-09", b: "2026-10-10", c: null },
      "date",
    );

    expect(shown.map((property) => [property.pageId, property.type, property.value])).toEqual([
      ["a", "date", "2026-10-09"],
      ["b", "date", "2026-10-10"],
      ["c", "date", null],
    ]);
  });

  it("lets the month grid place a page on its pending day before the save is done", () => {
    const shown = withPendingValues([], "Due", { a: "2026-10-09" }, "date");

    const month = buildCalendarMonth([a], shown, "Due", 2026, 9, 0);

    expect(daysWithPages(month)).toEqual(["2026-10-09: a"]);
  });
});

describe("nextFocusDate", () => {
  const ltr = { weekStart: 0, isRtl: false };
  const rtl = { weekStart: 6, isRtl: true };

  it("moves one day with left and right, and a week with up and down", () => {
    expect(nextFocusDate("2026-10-14", "ArrowRight", ltr)).toBe("2026-10-15");
    expect(nextFocusDate("2026-10-14", "ArrowLeft", ltr)).toBe("2026-10-13");
    expect(nextFocusDate("2026-10-14", "ArrowDown", ltr)).toBe("2026-10-21");
    expect(nextFocusDate("2026-10-14", "ArrowUp", ltr)).toBe("2026-10-07");
  });

  it("follows the screen in a right-to-left calendar: right is the day before", () => {
    expect(nextFocusDate("2026-10-14", "ArrowRight", rtl)).toBe("2026-10-13");
    expect(nextFocusDate("2026-10-14", "ArrowLeft", rtl)).toBe("2026-10-15");
    expect(nextFocusDate("2026-10-14", "ArrowDown", rtl)).toBe("2026-10-21");
  });

  it("leaves the month with arrows, so the calendar can follow", () => {
    expect(nextFocusDate("2026-10-31", "ArrowRight", ltr)).toBe("2026-11-01");
    expect(nextFocusDate("2026-10-01", "ArrowLeft", ltr)).toBe("2026-09-30");
    expect(nextFocusDate("2026-12-28", "ArrowDown", ltr)).toBe("2027-01-04");
  });

  it("goes to the start and end of the week, without leaving the month", () => {
    // 14 Oct 2026 is a Wednesday.
    expect(nextFocusDate("2026-10-14", "Home", ltr)).toBe("2026-10-11");
    expect(nextFocusDate("2026-10-14", "End", ltr)).toBe("2026-10-17");
    expect(nextFocusDate("2026-10-14", "Home", { weekStart: 6, isRtl: false })).toBe(
      "2026-10-10",
    );
    // The first week starts in September, the last ends in November.
    expect(nextFocusDate("2026-10-01", "Home", ltr)).toBe("2026-10-01");
    expect(nextFocusDate("2026-10-31", "End", ltr)).toBe("2026-10-31");
    expect(nextFocusDate("2026-10-29", "End", ltr)).toBe("2026-10-31");
  });

  it("goes to the same day of the next or previous month, or its last day", () => {
    expect(nextFocusDate("2026-10-14", "PageDown", ltr)).toBe("2026-11-14");
    expect(nextFocusDate("2026-10-14", "PageUp", ltr)).toBe("2026-09-14");
    expect(nextFocusDate("2026-01-31", "PageDown", ltr)).toBe("2026-02-28");
  });

  it("knows which keys it handles", () => {
    expect(isFocusKey("PageUp")).toBe(true);
    expect(isFocusKey("Enter")).toBe(false);
    expect(isFocusKey("a")).toBe(false);
  });
});
