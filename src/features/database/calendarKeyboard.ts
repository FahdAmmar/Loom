import type { KeyboardCoordinateGetter } from "@dnd-kit/core";

import type { Box, TargetBox } from "@/features/database/boardKeyboard";

type Direction = "left" | "right" | "up" | "down";
type Position = { x: number; y: number };

// The chip is put a little inside the target, so it is clearly over that one and not its border.
const INSET = 4;

const centerX = (box: Box) => box.left + box.width / 2;
const centerY = (box: Box) => box.top + box.height / 2;
const contains = (box: Box, x: number, y: number) =>
  x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;

/**
 * Where a dragged chip goes to sit over the day (or the "No date" tray) next to the one it is over,
 * or `undefined` at the edge. Targets are compared by where they are on the screen, so the same
 * keys work in a right-to-left calendar, where the days run the other way. Up and down also reach
 * the tray, which is wide: it sits under whichever day's column it spans.
 */
export function nextDayPosition(
  targets: TargetBox[],
  chip: Box,
  direction: Direction,
): Position | undefined {
  const x = centerX(chip);
  const y = centerY(chip);
  const current =
    targets.find(({ box }) => contains(box, x, y)) ??
    [...targets].sort(
      (a, b) =>
        Math.hypot(centerX(a.box) - x, centerY(a.box) - y) -
        Math.hypot(centerX(b.box) - x, centerY(b.box) - y),
    )[0];
  if (!current) return undefined;

  const from = current.box;
  const isHorizontal = direction === "left" || direction === "right";
  let target: TargetBox | undefined;
  let nearest = Infinity;

  for (const candidate of targets) {
    if (candidate.id === current.id) continue;
    const { box } = candidate;
    // Left and right stay in the row of the current target; up and down in its column.
    const isAligned = isHorizontal
      ? contains(box, centerX(box), centerY(from))
      : contains(box, centerX(from), centerY(box));
    if (!isAligned) continue;

    const distance = {
      right: centerX(box) - centerX(from),
      left: centerX(from) - centerX(box),
      down: centerY(box) - centerY(from),
      up: centerY(from) - centerY(box),
    }[direction];
    if (distance <= 1) continue; // not on that side (1px of slack for rounding)
    if (distance < nearest) {
      nearest = distance;
      target = candidate;
    }
  }
  return target && { x: target.box.left + INSET, y: target.box.top + INSET };
}

const DIRECTION_BY_KEY: Record<string, Direction | undefined> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

/**
 * Lets the arrow keys carry a picked-up chip from day to day (one step each, instead of dnd-kit's
 * 25px). The droppables of a calendar are its days and the tray, so every enabled one is a target.
 * Other keys do nothing here.
 */
export function createCalendarKeyboardCoordinates(): KeyboardCoordinateGetter {
  return (event, { context: { collisionRect, droppableRects, droppableContainers } }) => {
    const direction = DIRECTION_BY_KEY[event.code];
    if (!direction || !collisionRect) return undefined;
    event.preventDefault();

    const targets: TargetBox[] = [];
    for (const container of droppableContainers.getEnabled()) {
      const rect = droppableRects.get(container.id);
      if (rect) targets.push({ id: String(container.id), box: rect });
    }
    return nextDayPosition(targets, collisionRect, direction);
  };
}
