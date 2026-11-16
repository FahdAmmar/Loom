import { describe, expect, it, vi } from "vitest";

import {
  createBoardKeyboardCoordinates,
  nextCardPosition,
  nextColumnPosition,
  type Box,
  type TargetBox,
} from "@/features/database/boardKeyboard";
import { boardColumnId } from "@/features/database/boardUtils";

const column = (id: string, left: number, width = 200): TargetBox => ({
  id,
  box: { left, top: 100, width, height: 400 },
});

const card = (left: number, top = 150): Box => ({ left, top, width: 180, height: 60 });

describe("nextColumnPosition", () => {
  const columns = [column("a", 0), column("b", 220), column("c", 440)];

  it("moves to the column on the right and centres the card over it", () => {
    // Card sits in column a (0–200); b spans 220–420, so a 180px card goes to left 230.
    expect(nextColumnPosition(columns, card(10), "right")).toEqual({ x: 230, y: 150 });
  });

  it("moves to the column on the left", () => {
    expect(nextColumnPosition(columns, card(450), "left")).toEqual({ x: 230, y: 150 });
  });

  it("takes the nearest column, not the far one", () => {
    expect(nextColumnPosition(columns, card(10), "right")?.x).toBe(230);
    expect(nextColumnPosition(columns, card(230), "right")?.x).toBe(450);
  });

  it("stays put at the last column on that side", () => {
    expect(nextColumnPosition(columns, card(450), "right")).toBeUndefined();
    expect(nextColumnPosition(columns, card(10), "left")).toBeUndefined();
  });

  it("follows the screen, not the data order, so right-to-left works", () => {
    // In a right-to-left board the first column is drawn on the right.
    const mirrored = [column("a", 440), column("b", 220), column("c", 0)];

    expect(nextColumnPosition(mirrored, card(450), "left")).toEqual({ x: 230, y: 150 });
    expect(nextColumnPosition(mirrored, card(450), "right")).toBeUndefined();
  });

  it("keeps the card inside the column vertically", () => {
    const tall = { left: 220, top: 100, width: 200, height: 400 };

    expect(nextColumnPosition([{ id: "b", box: tall }], card(0, 20), "right")?.y).toBe(100);
    expect(nextColumnPosition([{ id: "b", box: tall }], card(0, 900), "right")?.y).toBe(440);
  });

  it("does nothing when there are no other columns", () => {
    expect(nextColumnPosition([], card(0), "right")).toBeUndefined();
    expect(nextColumnPosition([column("a", 0)], card(10), "right")).toBeUndefined();
  });
});

describe("nextCardPosition", () => {
  // Three cards stacked in a column that spans 0–200, and one card in the next column.
  const stacked = (id: string, top: number, height = 60, left = 0): TargetBox => ({
    id,
    box: { left, top, width: 200, height },
  });
  const cards = [
    stacked("a", 100),
    stacked("b", 168),
    stacked("c", 236),
    stacked("z", 168, 60, 220),
  ];
  const dragged = (top: number): Box => ({ left: 10, top, width: 180, height: 60 });

  it("moves down onto the next card of the same column", () => {
    expect(nextCardPosition(cards, dragged(100), "down")).toEqual({ x: 0, y: 168 });
    expect(nextCardPosition(cards, dragged(168), "down")).toEqual({ x: 0, y: 236 });
  });

  it("moves up onto the previous card", () => {
    expect(nextCardPosition(cards, dragged(236), "up")).toEqual({ x: 0, y: 168 });
  });

  it("never picks a card from another column", () => {
    expect(nextCardPosition(cards, dragged(100), "down")?.x).toBe(0);
  });

  it("stays put at the ends of the column", () => {
    expect(nextCardPosition(cards, dragged(236), "down")).toBeUndefined();
    expect(nextCardPosition(cards, dragged(100), "up")).toBeUndefined();
  });

  it("goes back through the card's own first place when it moves the other way", () => {
    // The dragged card started at a (100), went down to c, and now has b and a's old place above.
    expect(nextCardPosition(cards, dragged(236), "up")).toEqual({ x: 0, y: 168 });
    expect(nextCardPosition(cards, dragged(168), "up")).toEqual({ x: 0, y: 100 });
  });

  it("does nothing in an empty column", () => {
    expect(nextCardPosition([], dragged(100), "down")).toBeUndefined();
  });
});

describe("createBoardKeyboardCoordinates", () => {
  const rect = (left: number, top: number, width = 200, height = 60) => ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  });
  const todo = boardColumnId("Todo");
  const done = boardColumnId("Done");
  const rects = new Map([
    [todo, rect(0, 0, 200, 400)],
    [done, rect(220, 0, 200, 400)],
    ["a", rect(0, 40)],
    ["b", rect(0, 108)],
    ["c", rect(220, 40)],
  ]);

  function press(code: string, canReorder: boolean, collisionRect = rect(0, 40)) {
    const preventDefault = vi.fn();
    const getter = createBoardKeyboardCoordinates(() => canReorder);
    const result = getter(
      { code, preventDefault } as never,
      {
        currentCoordinates: { x: 0, y: 0 },
        context: {
          collisionRect,
          droppableRects: rects,
          droppableContainers: { getEnabled: () => [...rects.keys()].map((id) => ({ id })) },
        },
      } as never,
    );
    return { result, preventDefault };
  }

  it("takes ArrowRight to the next column, not to a card inside it", () => {
    const { result, preventDefault } = press("ArrowRight", true);

    expect(result).toEqual({ x: 220, y: 40 });
    expect(preventDefault).toHaveBeenCalled();
  });

  it("takes ArrowDown to the next card of the column", () => {
    expect(press("ArrowDown", true).result).toEqual({ x: 0, y: 108 });
  });

  it("ignores up and down when the board is sorted, and leaves the key to the page", () => {
    const { result, preventDefault } = press("ArrowDown", false);

    expect(result).toBeUndefined();
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it("still moves between columns when the board is sorted", () => {
    expect(press("ArrowRight", false).result).toEqual({ x: 220, y: 40 });
  });

  it("ignores every other key", () => {
    expect(press("KeyA", true).result).toBeUndefined();
  });
});
