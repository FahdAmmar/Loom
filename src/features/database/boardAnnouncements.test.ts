import { afterEach, describe, expect, it } from "vitest";

import {
  buildBoardAnnouncements,
  buildBoardInstructions,
} from "@/features/database/boardAnnouncements";
import { buildBoardColumns } from "@/features/database/boardUtils";
import type { MessageKey, MessageParams } from "@/i18n";
import { makePage, makeProperty } from "@/test/fixtures";

const pages = [
  makePage({ id: "a", title: "Plan" }),
  makePage({ id: "b", title: "" }),
  makePage({ id: "c", title: "Ship" }),
  makePage({ id: "d", title: "Test" }),
];
const options = ["Todo", "Done"];
const properties = [
  makeProperty({ pageId: "a", key: "Status", value: "Todo", options }),
  makeProperty({ pageId: "c", key: "Status", value: "Todo", options }),
  makeProperty({ pageId: "d", key: "Status", value: "Todo", options }),
];
const columns = buildBoardColumns(pages, properties, "Status");

// A translate stand-in that exposes the key and the parameters it was given.
const t = (key: MessageKey, params?: MessageParams) =>
  `${key}|${Object.entries(params ?? {})
    .map(([name, value]) => `${name}=${value}`)
    .join(",")}`;

let reorderable = true;
const announcements = buildBoardAnnouncements(
  () => columns,
  (column) => column.value ?? "No value",
  "Untitled",
  t,
  () => reorderable,
);

const doneColumn = columns.find((column) => column.value === "Done")!;
const todoColumn = columns.find((column) => column.value === "Todo")!;
const event = (activeId: string, overId?: string) =>
  ({
    active: { id: activeId },
    over: overId === undefined ? null : { id: overId },
  }) as never;

describe("buildBoardAnnouncements", () => {
  it("says which column the picked-up page is in", () => {
    expect(announcements.onDragStart?.(event("a"))).toBe(
      "boardView.pickedUp|title=Plan,column=Todo",
    );
  });

  it("names the column the page is over while it moves", () => {
    expect(announcements.onDragOver?.(event("a", doneColumn.id))).toBe(
      "boardView.overColumn|title=Plan,column=Done",
    );
  });

  it("says nothing while the page is over no column", () => {
    expect(announcements.onDragOver?.(event("a"))).toBeUndefined();
  });

  it("names the column the page was dropped in", () => {
    expect(announcements.onDragEnd?.(event("a", doneColumn.id))).toBe(
      "boardView.dropped|title=Plan,column=Done",
    );
  });

  it("says the move was cancelled, and where the page is, when dropped outside every column", () => {
    expect(announcements.onDragEnd?.(event("a"))).toBe(
      "boardView.cancelled|title=Plan,column=Todo",
    );
    expect(announcements.onDragCancel?.(event("a", todoColumn.id))).toBe(
      "boardView.cancelled|title=Plan,column=Todo",
    );
  });

  it("calls a page with no title by the untitled name", () => {
    expect(announcements.onDragStart?.(event("b"))).toBe(
      "boardView.pickedUp|title=Untitled,column=No value",
    );
  });

  it("names the column when the page is over a card of another column", () => {
    expect(announcements.onDragOver?.(event("b", "a"))).toBe(
      "boardView.overColumn|title=Untitled,column=Todo",
    );
    expect(announcements.onDragEnd?.(event("b", "a"))).toBe(
      "boardView.dropped|title=Untitled,column=Todo",
    );
  });

  describe("over a card of its own column", () => {
    afterEach(() => {
      reorderable = true;
    });

    it("says the place the page would take", () => {
      expect(announcements.onDragOver?.(event("a", "d"))).toBe(
        "boardView.overPosition|title=Plan,column=Todo,position=3,total=3",
      );
    });

    it("says the place the page was dropped at", () => {
      expect(announcements.onDragEnd?.(event("a", "c"))).toBe(
        "boardView.droppedPosition|title=Plan,column=Todo,position=2,total=3",
      );
    });

    it("says where it stays when dropped on itself", () => {
      expect(announcements.onDragEnd?.(event("c", "c"))).toBe(
        "boardView.droppedPosition|title=Ship,column=Todo,position=2,total=3",
      );
    });

    it("names only the column when the board is sorted, because the card cannot be placed", () => {
      reorderable = false;

      expect(announcements.onDragOver?.(event("a", "d"))).toBe(
        "boardView.overColumn|title=Plan,column=Todo",
      );
      expect(announcements.onDragEnd?.(event("a", "d"))).toBe(
        "boardView.dropped|title=Plan,column=Todo",
      );
    });

    it("names only the column when it is over the column itself", () => {
      expect(announcements.onDragOver?.(event("a", todoColumn.id))).toBe(
        "boardView.overColumn|title=Plan,column=Todo",
      );
    });
  });

  it("says nothing for a page that is not on the board", () => {
    expect(announcements.onDragStart?.(event("gone"))).toBeUndefined();
  });
});

describe("buildBoardInstructions", () => {
  it("gives the draggable instructions through the dictionary", () => {
    expect(buildBoardInstructions(t).draggable).toBe("boardView.instructions|");
  });
});
