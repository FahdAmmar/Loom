import { describe, expect, it } from "vitest";

import type { Box, TargetBox } from "@/features/database/boardKeyboard";
import { nextDayPosition } from "@/features/database/calendarKeyboard";

// Three weeks of three days, each cell 100×80, and a "No date" tray under them.
const cell = (id: string, column: number, row: number): TargetBox => ({
  id,
  box: { left: column * 100, top: 50 + row * 80, width: 100, height: 80 },
});
const days = [
  cell("d1", 0, 0),
  cell("d2", 1, 0),
  cell("d3", 2, 0),
  cell("d4", 0, 1),
  cell("d5", 1, 1),
  cell("d6", 2, 1),
];
const tray: TargetBox = { id: "tray", box: { left: 0, top: 230, width: 300, height: 60 } };
const targets = [...days, tray];

/** A chip 80×20 at the top-left of a target, as the first key press leaves it. */
const chipIn = (target: TargetBox, dx = 4, dy = 4): Box => ({
  left: target.box.left + dx,
  top: target.box.top + dy,
  width: 80,
  height: 20,
});

describe("nextDayPosition", () => {
  it("moves one day right and puts the chip just inside it", () => {
    expect(nextDayPosition(targets, chipIn(days[0]), "right")).toEqual({ x: 104, y: 54 });
  });

  it("moves one day left, one row down and one row up", () => {
    expect(nextDayPosition(targets, chipIn(days[1]), "left")).toEqual({ x: 4, y: 54 });
    expect(nextDayPosition(targets, chipIn(days[1]), "down")).toEqual({ x: 104, y: 134 });
    expect(nextDayPosition(targets, chipIn(days[4]), "up")).toEqual({ x: 104, y: 54 });
  });

  it("starts from the day the chip is in even when the chip sits left of its middle", () => {
    // The chip's own day is not "to the right" of it just because the chip is at its left edge.
    expect(nextDayPosition(targets, chipIn(days[0], 2, 2), "right")).toEqual({ x: 104, y: 54 });
  });

  it("goes from the last row down to the tray, and back up to the day above its middle", () => {
    expect(nextDayPosition(targets, chipIn(days[3]), "down")).toEqual({ x: 4, y: 234 });
    expect(nextDayPosition(targets, chipIn(tray, 110, 4), "up")).toEqual({ x: 104, y: 134 });
  });

  it("stays put at an edge", () => {
    expect(nextDayPosition(targets, chipIn(days[2]), "right")).toBeUndefined();
    expect(nextDayPosition(targets, chipIn(days[0]), "left")).toBeUndefined();
    expect(nextDayPosition(targets, chipIn(days[0]), "up")).toBeUndefined();
    expect(nextDayPosition(targets, chipIn(tray), "down")).toBeUndefined();
  });

  it("does not move sideways out of the tray, which is the only target in its row", () => {
    expect(nextDayPosition(targets, chipIn(tray), "right")).toBeUndefined();
    expect(nextDayPosition(targets, chipIn(tray), "left")).toBeUndefined();
  });

  it("follows the screen, so a mirrored right-to-left grid works with the same keys", () => {
    // d1 is drawn on the right: pressing right from d2 finds nothing further, left finds d3's place.
    const mirrored = [cell("d1", 2, 0), cell("d2", 1, 0), cell("d3", 0, 0)];

    expect(nextDayPosition(mirrored, chipIn(mirrored[1]), "right")).toEqual({ x: 204, y: 54 });
    expect(nextDayPosition(mirrored, chipIn(mirrored[1]), "left")).toEqual({ x: 4, y: 54 });
  });

  it("uses the nearest target when the chip is over none of them", () => {
    const outside: Box = { left: 130, top: 10, width: 80, height: 20 };

    expect(nextDayPosition(targets, outside, "down")).toEqual({ x: 104, y: 134 });
  });

  it("does nothing without targets", () => {
    expect(nextDayPosition([], chipIn(days[0]), "right")).toBeUndefined();
  });
});
