import { describe, expect, it } from "vitest";

import type { TableFilter } from "@/features/database/tableUtils";
import {
  addView,
  createView,
  DEFAULT_VIEW_ID,
  deleteView,
  duplicateView,
  getActiveView,
  readDatabaseContent,
  setActiveView,
  uniqueViewName,
  updateView,
  type DatabaseContent,
  type DatabaseView,
} from "@/features/database/viewConfig";

const FILTER: TableFilter = { id: "f1", key: "Status", operator: "equals", value: "Done" };

function view(id: string, overrides: Partial<DatabaseView> = {}): DatabaseView {
  return { ...createView(id), name: `View ${id}`, ...overrides };
}

function config(ids: string[], activeViewId = ids[0]): DatabaseContent {
  return { views: ids.map((id) => view(id)), activeViewId };
}

describe("readDatabaseContent", () => {
  it("opens a block that has no views as one table view", () => {
    const result = readDatabaseContent({});

    expect(result.views).toEqual([createView(DEFAULT_VIEW_ID)]);
    expect(result.activeViewId).toBe(DEFAULT_VIEW_ID);
  });

  it("ignores the keys of an old block, such as the seeded viewType", () => {
    const result = readDatabaseContent({ viewType: "table" });

    expect(result.views).toHaveLength(1);
    expect(result.views[0]).toMatchObject({ type: "table", filters: [], sort: null });
  });

  it("reads a stored view back unchanged", () => {
    const stored = view("v1", {
      filters: [FILTER],
      sort: { key: "Status", direction: "desc" },
      groupKey: "Status",
    });

    const result = readDatabaseContent({ views: [stored], activeViewId: "v1" });

    expect(result).toEqual({ views: [stored], activeViewId: "v1" });
  });

  it("falls back to one default view when the views are not a list", () => {
    for (const views of ["nope", 7, null, { a: 1 }]) {
      expect(readDatabaseContent({ views }).views).toEqual([createView(DEFAULT_VIEW_ID)]);
    }
  });

  it("drops a view that is damaged and keeps the others", () => {
    const result = readDatabaseContent({
      views: [
        view("good"),
        null,
        "text",
        { name: "no id", type: "table" },
        { id: "", type: "table" },
        { id: "no-type" },
        { id: "unknown-type", type: "timeline" },
      ],
    });

    expect(result.views.map((v) => v.id)).toEqual(["good"]);
  });

  it("keeps only the first of two views with the same id", () => {
    const result = readDatabaseContent({
      views: [view("same", { name: "First" }), view("same", { name: "Second" })],
    });

    expect(result.views.map((v) => v.name)).toEqual(["First"]);
  });

  it("repairs the parts of a view on their own", () => {
    const result = readDatabaseContent({
      views: [{ id: "v1", type: "table", name: 5, groupKey: 9, filters: "x", sort: "y" }],
    });

    expect(result.views[0]).toEqual({
      id: "v1",
      type: "table",
      name: "",
      groupKey: "",
      boardGroupKey: "",
      visibleProperties: [],
      dateKey: "",
      aggregates: {},
      filters: [],
      sort: null,
    });
  });

  it("drops a damaged filter but keeps the good ones next to it", () => {
    const result = readDatabaseContent({
      views: [
        {
          ...view("v1"),
          filters: [
            FILTER,
            { id: "f2", key: "Status", operator: "startsWith", value: "x" },
            { id: "f3", key: "Status", operator: "equals" },
            { key: "Status", operator: "equals", value: "x" },
            null,
          ],
        },
      ],
    });

    expect(result.views[0].filters).toEqual([FILTER]);
  });

  it("drops a sort with no column or a direction that does not exist", () => {
    for (const sort of [
      { key: "", direction: "asc" },
      { key: "A", direction: "up" },
      { key: "A" },
    ]) {
      expect(
        readDatabaseContent({ views: [{ ...view("v1"), sort }] }).views[0].sort,
      ).toBeNull();
    }
  });

  it("keeps settings that name a column which no longer exists", () => {
    const stale = view("v1", {
      filters: [{ id: "f1", key: "Deleted column", operator: "contains", value: "x" }],
      sort: { key: "Deleted column", direction: "asc" },
      groupKey: "Deleted column",
    });

    expect(readDatabaseContent({ views: [stale] }).views[0]).toEqual(stale);
  });

  it("reads a board view and gives the board settings of an older view their defaults", () => {
    const { boardGroupKey: _key, visibleProperties: _shown, ...oldView } = view("old");
    const board = view("board", {
      type: "board",
      boardGroupKey: "Status",
      visibleProperties: ["Owner", "Due"],
    });

    const result = readDatabaseContent({ views: [oldView, board] });

    expect(result.views[0]).toMatchObject({ boardGroupKey: "", visibleProperties: [] });
    expect(result.views[1]).toEqual(board);
  });

  it("repairs damaged board settings without dropping the view", () => {
    const damaged = {
      ...view("board"),
      type: "board",
      boardGroupKey: 7,
      visibleProperties: [1, "A"],
    };

    expect(readDatabaseContent({ views: [damaged] }).views[0]).toMatchObject({
      type: "board",
      boardGroupKey: "",
      visibleProperties: [],
    });
  });

  it("reads a calendar view and gives an older view an empty date property", () => {
    const { dateKey: _key, ...oldView } = view("old");
    const calendar = view("calendar", { type: "calendar", dateKey: "Due" });

    const result = readDatabaseContent({ views: [oldView, calendar] });

    expect(result.views[0]).toMatchObject({ type: "table", dateKey: "" });
    expect(result.views[1]).toEqual(calendar);
  });

  it("repairs a damaged date property without dropping the view", () => {
    const damaged = { ...view("calendar"), type: "calendar", dateKey: 7 };

    expect(readDatabaseContent({ views: [damaged] }).views[0]).toMatchObject({
      type: "calendar",
      dateKey: "",
    });
  });

  it("reads a gallery view with the properties its cards show", () => {
    const gallery = view("g", { type: "gallery", visibleProperties: ["Owner", "Due"] });

    expect(readDatabaseContent({ views: [gallery] }).views[0]).toEqual(gallery);
  });

  it("repairs a gallery view's damaged property list without dropping the view", () => {
    const damaged = { ...view("g"), type: "gallery", visibleProperties: "Owner" };

    expect(readDatabaseContent({ views: [damaged] }).views[0]).toMatchObject({
      type: "gallery",
      visibleProperties: [],
    });
  });

  it("copies a gallery view's properties, so changing the copy leaves the original alone", () => {
    const original = view("g", { type: "gallery", visibleProperties: ["Owner"] });
    const result = duplicateView({ views: [original], activeViewId: "g" }, "g", "g2", "Copy");

    result.views[1].visibleProperties.push("Due");
    expect(result.views[0].visibleProperties).toEqual(["Owner"]);
  });

  it("creates a calendar view with the settings every view starts with", () => {
    expect(createView("c", "calendar", "Calendar")).toEqual({
      ...createView("c"),
      type: "calendar",
      name: "Calendar",
    });
  });

  it("gives a view with no stored summaries none", () => {
    expect(
      readDatabaseContent({ views: [{ id: "a", type: "table" }] }).views[0].aggregates,
    ).toEqual({});
    expect(createView("t").aggregates).toEqual({});
  });

  it("reads the summaries a table view stored", () => {
    const stored = {
      id: "a",
      type: "table",
      aggregates: { Cost: "sum", Done: "percentChecked" },
    };

    expect(readDatabaseContent({ views: [stored] }).views[0].aggregates).toEqual({
      Cost: "sum",
      Done: "percentChecked",
    });
  });

  it("drops a damaged summary on its own and keeps the others", () => {
    const stored = {
      id: "a",
      type: "table",
      aggregates: { Cost: "sum", Owner: "median", Notes: 3, Status: "none" },
    };

    expect(readDatabaseContent({ views: [stored] }).views[0].aggregates).toEqual({
      Cost: "sum",
    });
  });

  it("repairs summaries that are not an object without dropping the view", () => {
    for (const aggregates of [null, "sum", ["sum"], 4]) {
      const result = readDatabaseContent({ views: [{ id: "a", type: "table", aggregates }] });
      expect(result.views).toHaveLength(1);
      expect(result.views[0].aggregates).toEqual({});
    }
  });

  it("copies a table view's summaries, so changing the copy leaves the original alone", () => {
    const original = view("t", { aggregates: { Cost: "sum" } });
    const result = duplicateView({ views: [original], activeViewId: "t" }, "t", "t2", "Copy");

    result.views[1].aggregates.Cost = "max";
    expect(result.views[0].aggregates).toEqual({ Cost: "sum" });
  });

  it("shows the first view when the stored active view is missing or unknown", () => {
    const views = [view("a"), view("b")];

    expect(readDatabaseContent({ views }).activeViewId).toBe("a");
    expect(readDatabaseContent({ views, activeViewId: "gone" }).activeViewId).toBe("a");
    expect(readDatabaseContent({ views, activeViewId: 3 }).activeViewId).toBe("a");
    expect(readDatabaseContent({ views, activeViewId: "b" }).activeViewId).toBe("b");
  });
});

describe("getActiveView", () => {
  it("returns the view that is shown", () => {
    expect(getActiveView(config(["a", "b"], "b")).id).toBe("b");
  });
});

describe("setActiveView", () => {
  it("switches to a view that exists and ignores one that does not", () => {
    const start = config(["a", "b"]);

    expect(setActiveView(start, "b").activeViewId).toBe("b");
    expect(setActiveView(start, "gone")).toBe(start);
  });
});

describe("updateView", () => {
  it("changes only the named view, so views keep independent settings", () => {
    const start = config(["a", "b"]);

    const next = updateView(start, "a", { filters: [FILTER], groupKey: "Status" });

    expect(next.views[0]).toMatchObject({ filters: [FILTER], groupKey: "Status" });
    expect(next.views[1]).toEqual(start.views[1]);
    expect(start.views[0].filters).toEqual([]);
  });

  it("clears a sort with null", () => {
    const start = updateView(config(["a"]), "a", { sort: { key: "A", direction: "asc" } });

    expect(updateView(start, "a", { sort: null }).views[0].sort).toBeNull();
  });
});

describe("addView", () => {
  it("adds the view at the end and shows it", () => {
    const next = addView(config(["a"]), view("b"));

    expect(next.views.map((v) => v.id)).toEqual(["a", "b"]);
    expect(next.activeViewId).toBe("b");
  });
});

describe("duplicateView", () => {
  it("puts a copy with the same settings right after the original and shows it", () => {
    const start: DatabaseContent = {
      views: [
        view("a", { filters: [FILTER], sort: { key: "Status", direction: "asc" } }),
        view("b"),
      ],
      activeViewId: "a",
    };

    const next = duplicateView(start, "a", "copy", "A (copy)");

    expect(next.views.map((v) => v.id)).toEqual(["a", "copy", "b"]);
    expect(next.views[1]).toMatchObject({
      name: "A (copy)",
      filters: [FILTER],
      sort: start.views[0].sort,
    });
    expect(next.activeViewId).toBe("copy");
  });

  it("copies the settings, so changing the copy leaves the original alone", () => {
    const start: DatabaseContent = {
      views: [view("a", { filters: [FILTER] })],
      activeViewId: "a",
    };
    const copied = duplicateView(start, "a", "copy", "Copy");

    const edited = updateView(copied, "copy", {
      filters: [{ ...FILTER, value: "Other" }],
    });

    expect(edited.views[0].filters[0].value).toBe("Done");
    expect(copied.views[0].filters).not.toBe(copied.views[1].filters);
  });

  it("copies the card properties of a board, so changing the copy leaves the original alone", () => {
    const start: DatabaseContent = {
      views: [
        view("a", { type: "board", boardGroupKey: "Status", visibleProperties: ["Owner"] }),
      ],
      activeViewId: "a",
    };
    const copied = duplicateView(start, "a", "copy", "Copy");

    const edited = updateView(copied, "copy", { visibleProperties: ["Owner", "Due"] });

    expect(edited.views[0].visibleProperties).toEqual(["Owner"]);
    expect(edited.views[1]).toMatchObject({ type: "board", boardGroupKey: "Status" });
  });

  it("keeps the date property of a calendar in its copy", () => {
    const start: DatabaseContent = {
      views: [view("a", { type: "calendar", dateKey: "Due" })],
      activeViewId: "a",
    };

    const copied = duplicateView(start, "a", "copy", "Copy");

    expect(copied.views[1]).toMatchObject({ type: "calendar", dateKey: "Due" });
    expect(updateView(copied, "copy", { dateKey: "Start" }).views[0].dateKey).toBe("Due");
  });

  it("does nothing for a view that is not there", () => {
    const start = config(["a"]);

    expect(duplicateView(start, "gone", "copy", "Copy")).toBe(start);
  });
});

describe("deleteView", () => {
  it("never removes the last view", () => {
    const start = config(["a"]);

    expect(deleteView(start, "a")).toBe(start);
  });

  it("removes a view that is not shown and keeps the shown one", () => {
    const next = deleteView(config(["a", "b", "c"], "a"), "b");

    expect(next.views.map((v) => v.id)).toEqual(["a", "c"]);
    expect(next.activeViewId).toBe("a");
  });

  it("shows the view that takes its place when the shown view is removed", () => {
    expect(deleteView(config(["a", "b", "c"], "b"), "b").activeViewId).toBe("c");
    expect(deleteView(config(["a", "b", "c"], "c"), "c").activeViewId).toBe("b");
    expect(deleteView(config(["a", "b", "c"], "a"), "a").activeViewId).toBe("b");
  });

  it("does nothing for a view that is not there", () => {
    const start = config(["a", "b"]);

    expect(deleteView(start, "gone")).toBe(start);
  });
});

describe("uniqueViewName", () => {
  it("keeps a name that is free", () => {
    expect(uniqueViewName("Table", [view("a", { name: "Tasks" })])).toBe("Table");
  });

  it("numbers a name that is taken, whatever its case", () => {
    const views = [view("a", { name: "Table" }), view("b", { name: "table 2" })];

    expect(uniqueViewName("Table", views)).toBe("Table 3");
  });
});
