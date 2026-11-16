import type { KeyboardCoordinateGetter } from "@dnd-kit/core";

import { isBoardColumnId } from "@/features/database/boardUtils";

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A drop target (a column or a card) and where it is on the screen. */
export interface TargetBox {
  id: string;
  box: Box;
}

type Direction = "left" | "right" | "up" | "down";
type Position = { x: number; y: number };

const centerX = (box: Box) => box.left + box.width / 2;
const centerY = (box: Box) => box.top + box.height / 2;

/**
 * Where the top-left corner of a dragged card should go to sit over the neighbouring column on
 * one side of it, or `undefined` when there is none. "Left" and "right" are on the screen, so the
 * same keys work when the interface is right-to-left and the columns run the other way.
 */
export function nextColumnPosition(
  columns: TargetBox[],
  card: Box,
  direction: "left" | "right",
): Position | undefined {
  const from = centerX(card);
  const sideOf = (column: TargetBox) =>
    direction === "right" ? centerX(column.box) - from : from - centerX(column.box);

  let target: TargetBox | undefined;
  for (const column of columns) {
    const distance = sideOf(column);
    if (distance <= 1) continue; // not on that side (1px of slack for rounding)
    if (!target || distance < sideOf(target)) target = column;
  }
  if (!target) return undefined;

  const { box } = target;
  const lowestTop = Math.max(box.top, box.top + box.height - card.height);
  return {
    x: box.left + (box.width - card.width) / 2,
    y: Math.min(Math.max(card.top, box.top), lowestTop),
  };
}

/**
 * Where a dragged card goes to sit over the next card above or below it in its own column, or
 * `undefined` at the end of the column. Cards are visited one by one (the card's own first place
 * included), so a key press is always one step in the column.
 */
export function nextCardPosition(
  cards: TargetBox[],
  card: Box,
  direction: "up" | "down",
): Position | undefined {
  const from = centerY(card);
  const sideOf = (candidate: TargetBox) =>
    direction === "down" ? centerY(candidate.box) - from : from - centerY(candidate.box);
  const inSameColumn = ({ box }: TargetBox) =>
    centerX(card) >= box.left && centerX(card) <= box.left + box.width;

  let target: TargetBox | undefined;
  for (const candidate of cards) {
    if (!inSameColumn(candidate)) continue;
    const distance = sideOf(candidate);
    if (distance <= 1) continue; // not on that side (1px of slack for rounding)
    if (!target || distance < sideOf(target)) target = candidate;
  }
  return target && { x: target.box.left, y: target.box.top };
}

const DIRECTION_BY_KEY: Record<string, Direction | undefined> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

/**
 * Lets the arrow keys carry a picked-up card: left and right from column to column, up and down
 * from card to card inside its column (only while `canReorder` says the board is in page order).
 * dnd-kit's default moves it 25px per key press, which would be a long walk across a column. Other
 * keys do nothing here.
 */
export function createBoardKeyboardCoordinates(
  canReorder: () => boolean,
): KeyboardCoordinateGetter {
  return (event, { context: { collisionRect, droppableRects, droppableContainers } }) => {
    const direction = DIRECTION_BY_KEY[event.code];
    if (!direction || !collisionRect) return undefined;
    const isVertical = direction === "up" || direction === "down";
    if (isVertical && !canReorder()) return undefined;
    event.preventDefault();

    const columns: TargetBox[] = [];
    const cards: TargetBox[] = [];
    for (const container of droppableContainers.getEnabled()) {
      const rect = droppableRects.get(container.id);
      if (!rect) continue;
      (isBoardColumnId(container.id) ? columns : cards).push({
        id: String(container.id),
        box: rect,
      });
    }
    return isVertical
      ? nextCardPosition(cards, collisionRect, direction)
      : nextColumnPosition(columns, collisionRect, direction);
  };
}
