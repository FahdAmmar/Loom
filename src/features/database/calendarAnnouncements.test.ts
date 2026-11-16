import { describe, expect, it } from "vitest";

import {
  buildCalendarAnnouncements,
  buildCalendarInstructions,
} from "@/features/database/calendarAnnouncements";
import { calendarDayId, NO_DATE_DROP_ID } from "@/features/database/calendarUtils";
import type { MessageKey, MessageParams } from "@/i18n";

const titles: Record<string, string> = { a: "Plan", b: "Untitled", c: "Ship" };
const dates: Record<string, string | null> = { a: "2026-10-05", b: null, c: "2026-10-06" };

// A translate stand-in that exposes the key and the parameters it was given.
const t = (key: MessageKey, params?: MessageParams) =>
  `${key}|${Object.entries(params ?? {})
    .map(([name, value]) => `${name}=${value}`)
    .join(",")}`;

const announcements = buildCalendarAnnouncements(
  (pageId) => titles[pageId],
  (pageId) => dates[pageId],
  (dateKey) => dateKey ?? "No date",
  t,
);

const event = (activeId: string, overId?: string) =>
  ({
    active: { id: activeId },
    over: overId === undefined ? null : { id: overId },
  }) as never;

describe("buildCalendarAnnouncements", () => {
  it("says which day the picked-up page is on, or that it has no date", () => {
    expect(announcements.onDragStart?.(event("a"))).toBe(
      "calendarView.pickedUp|title=Plan,date=2026-10-05",
    );
    expect(announcements.onDragStart?.(event("b"))).toBe(
      "calendarView.pickedUp|title=Untitled,date=No date",
    );
  });

  it("names the day the page is over while it moves", () => {
    expect(announcements.onDragOver?.(event("a", calendarDayId("2026-10-09")))).toBe(
      "calendarView.overDay|title=Plan,date=2026-10-09",
    );
  });

  it("calls the tray 'No date'", () => {
    expect(announcements.onDragOver?.(event("a", NO_DATE_DROP_ID))).toBe(
      "calendarView.overDay|title=Plan,date=No date",
    );
  });

  it("says nothing while the page is over no day", () => {
    expect(announcements.onDragOver?.(event("a"))).toBeUndefined();
    expect(announcements.onDragOver?.(event("a", "page-c"))).toBeUndefined();
  });

  it("names the day the page was dropped on", () => {
    expect(announcements.onDragEnd?.(event("a", calendarDayId("2026-10-09")))).toBe(
      "calendarView.dropped|title=Plan,date=2026-10-09",
    );
    expect(announcements.onDragEnd?.(event("a", NO_DATE_DROP_ID))).toBe(
      "calendarView.dropped|title=Plan,date=No date",
    );
  });

  it("says the move was cancelled, and where the page is, when it is dropped on no day", () => {
    expect(announcements.onDragEnd?.(event("a"))).toBe(
      "calendarView.cancelled|title=Plan,date=2026-10-05",
    );
    expect(announcements.onDragEnd?.(event("c", "page-a"))).toBe(
      "calendarView.cancelled|title=Ship,date=2026-10-06",
    );
    expect(announcements.onDragCancel?.(event("b", calendarDayId("2026-10-09")))).toBe(
      "calendarView.cancelled|title=Untitled,date=No date",
    );
  });
});

describe("buildCalendarInstructions", () => {
  it("gives the screen reader instructions for a draggable chip", () => {
    expect(buildCalendarInstructions(t).draggable).toBe("calendarView.instructions|");
  });
});
