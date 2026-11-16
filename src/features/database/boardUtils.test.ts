import { describe, expect, it } from "vitest";

import {
  boardColumnId,
  buildBoardColumns,
  buildCardDetails,
  collectBoardOptions,
  describeCardProperty,
  dropIndexWithinColumn,
  findColumnOfPage,
  findDropColumn,
  isBoardColumnId,
  NO_VALUE_COLUMN_ID,
  optionsForNewProperty,
  planNewChoices,
  reorderPages,
  resolveBoardKey,
  resolveBoardSort,
  selectColumns,
  upsertProperty,
  withPendingValues,
} from "@/features/database/boardUtils";
import { MAX_OPTIONS, SELECT_PRESET_OPTIONS } from "@/lib/properties";
import { makePage, makeProperty } from "@/test/fixtures";

const a = makePage({ id: "a", title: "A" });
const b = makePage({ id: "b", title: "B" });
const c = makePage({ id: "c", title: "C" });

const status = (pageId: string, value: string | null, options?: string[]) =>
  makeProperty({ id: `status-${pageId}`, pageId, key: "Status", value, options });

const values = (columns: ReturnType<typeof buildBoardColumns>) =>
  columns.map((column) => column.value);

describe("selectColumns and resolveBoardKey", () => {
  const columns = [
    { key: "Due", type: "date" as const },
    { key: "Priority", type: "select" as const },
    { key: "Status", type: "select" as const },
  ];

  it("offers only select columns", () => {
    expect(selectColumns(columns).map((column) => column.key)).toEqual(["Priority", "Status"]);
  });

  it("keeps a stored key that is still a select column", () => {
    expect(resolveBoardKey("Status", columns)).toBe("Status");
  });

  it("falls back to the first select column when nothing is stored", () => {
    expect(resolveBoardKey("", columns)).toBe("Priority");
  });

  it("falls back when the stored column vanished or is not a select", () => {
    expect(resolveBoardKey("Deleted", columns)).toBe("Priority");
    expect(resolveBoardKey("Due", columns)).toBe("Priority");
  });

  it("is empty when there is no select column at all", () => {
    expect(resolveBoardKey("Status", [{ key: "Due", type: "date" }])).toBe("");
  });
});

describe("collectBoardOptions", () => {
  it("uses the shared preset for a property with no options of its own", () => {
    expect(collectBoardOptions([status("a", null)], "Status")).toEqual(SELECT_PRESET_OPTIONS);
  });

  it("joins the options of several pages in order of first appearance, without repeats", () => {
    const properties = [
      status("a", null, ["Todo", "Doing"]),
      status("b", null, ["Doing", "Done"]),
    ];

    expect(collectBoardOptions(properties, "Status")).toEqual(["Todo", "Doing", "Done"]);
  });

  it("adds the preset when some pages have no options of their own", () => {
    const properties = [status("a", null, ["Todo"]), status("b", null)];

    expect(collectBoardOptions(properties, "Status")).toEqual([
      "Todo",
      ...SELECT_PRESET_OPTIONS,
    ]);
  });

  it("ignores other keys and properties of another type", () => {
    const properties = [
      makeProperty({ key: "Other", options: ["x"] }),
      makeProperty({ key: "Status", type: "text", value: "y" }),
    ];

    expect(collectBoardOptions(properties, "Status")).toEqual([]);
  });
});

describe("buildBoardColumns", () => {
  it("makes a column per choice, empty ones included, and no value last", () => {
    const properties = [status("a", "Doing", ["Todo", "Doing", "Done"])];

    const columns = buildBoardColumns([a, b], properties, "Status");

    expect(values(columns)).toEqual(["Todo", "Doing", "Done", null]);
    expect(columns.map((column) => column.pages.map((page) => page.id))).toEqual([
      [],
      ["a"],
      [],
      ["b"],
    ]);
  });

  it("puts a page with no property, a null value or an empty value under no value", () => {
    const properties = [status("a", null), status("b", "")];

    const columns = buildBoardColumns([a, b, c], properties, "Status");

    expect(columns.at(-1)).toMatchObject({ id: NO_VALUE_COLUMN_ID, value: null });
    expect(columns.at(-1)?.pages.map((page) => page.id)).toEqual(["a", "b", "c"]);
  });

  it("takes the choices from the properties of every page", () => {
    const properties = [status("a", "Todo", ["Todo"]), status("b", "Done", ["Done"])];

    expect(values(buildBoardColumns([a, b], properties, "Status"))).toEqual([
      "Todo",
      "Done",
      null,
    ]);
  });

  it("keeps every column when a filter leaves only some of the pages", () => {
    const properties = [
      status("a", "Todo", ["Todo", "Done"]),
      status("b", "Done", ["Todo", "Done"]),
    ];

    const columns = buildBoardColumns([a], properties, "Status");

    expect(values(columns)).toEqual(["Todo", "Done", null]);
    expect(columns[1].pages).toEqual([]);
  });

  it("adds a column for a value that is no longer a choice, before no value", () => {
    const properties = [status("a", "Archived-old", ["Todo"]), status("b", "Todo", ["Todo"])];

    const columns = buildBoardColumns([a, b], properties, "Status");

    expect(values(columns)).toEqual(["Todo", "Archived-old", null]);
    expect(columns[1].pages.map((page) => page.id)).toEqual(["a"]);
  });

  it("keeps the order of the pages inside a column", () => {
    const properties = [
      status("a", "Todo", ["Todo"]),
      status("b", "Todo"),
      status("c", "Todo"),
    ];

    const columns = buildBoardColumns([c, a, b], properties, "Status");

    expect(columns[0].pages.map((page) => page.id)).toEqual(["c", "a", "b"]);
  });

  it("gives each column a distinct id, and a value that merely looks like another a column of its own", () => {
    const properties = [status("a", "none", ["none"])];

    const ids = buildBoardColumns([a], properties, "Status").map((column) => column.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(boardColumnId("none"));
    expect(boardColumnId("none")).not.toBe(NO_VALUE_COLUMN_ID);
  });

  it("does not lose a page whose stored value is not text but reads the same as another", () => {
    const damaged = makeProperty({ id: "num", pageId: "b", key: "Status", value: 1 });
    const properties = [status("a", "1", ["1"]), damaged];

    const columns = buildBoardColumns([a, b], properties, "Status");

    expect(columns[0].pages.map((page) => page.id).sort()).toEqual(["a", "b"]);
  });
});

describe("findColumnOfPage", () => {
  it("returns the column that holds the page", () => {
    const columns = buildBoardColumns([a, b], [status("a", "Todo", ["Todo"])], "Status");

    expect(findColumnOfPage(columns, "a")?.value).toBe("Todo");
    expect(findColumnOfPage(columns, "b")?.value).toBeNull();
    expect(findColumnOfPage(columns, "gone")).toBeUndefined();
  });
});

describe("optionsForNewProperty", () => {
  it("is undefined while every property uses the shared preset", () => {
    expect(optionsForNewProperty([status("a", null)], "Status")).toBeUndefined();
    expect(optionsForNewProperty([], "Status")).toBeUndefined();
  });

  it("is the joined choices as soon as one property has its own", () => {
    const properties = [
      status("a", null, ["Todo", "Done"]),
      status("b", null, ["Done", "Later"]),
    ];

    expect(optionsForNewProperty(properties, "Status")).toEqual(["Todo", "Done", "Later"]);
  });
});

describe("upsertProperty", () => {
  const first = status("a", "Todo");

  it("replaces the property with the same id and leaves the rest alone", () => {
    const other = status("b", "Done");

    const next = upsertProperty([first, other], { ...first, value: "Done" });

    expect(next).toEqual([{ ...first, value: "Done" }, other]);
  });

  it("adds a property it has not seen, and never changes the list it was given", () => {
    const list = [first];

    const next = upsertProperty(list, status("b", "Done"));

    expect(next).toHaveLength(2);
    expect(list).toHaveLength(1);
  });
});

describe("withPendingValues", () => {
  it("returns the same list when nothing is pending", () => {
    const properties = [status("a", "Todo")];

    expect(withPendingValues(properties, "Status", {})).toBe(properties);
  });

  it("shows the new value of a page that already has the property", () => {
    const properties = [status("a", "Todo"), status("b", "Todo")];

    const shown = withPendingValues(properties, "Status", { a: "Done" });

    expect(shown.map((property) => property.value)).toEqual(["Done", "Todo"]);
    expect(properties[0].value).toBe("Todo");
  });

  it("adds a stand-in for a page that has no property yet, so its card can already move", () => {
    const shown = withPendingValues([], "Status", { a: "Done" });

    expect(shown).toEqual([
      expect.objectContaining({ pageId: "a", key: "Status", value: "Done" }),
    ]);
    expect(shown[0].id).toBe("pending:a");
  });

  it("can show a page on its way back to no value", () => {
    const shown = withPendingValues([status("a", "Todo")], "Status", { a: null });

    expect(shown[0].value).toBeNull();
  });

  it("leaves properties of other keys alone", () => {
    const owner = makeProperty({ pageId: "a", key: "Owner", type: "text", value: "Sam" });

    const shown = withPendingValues([owner], "Status", { a: "Done" });

    expect(shown[0]).toBe(owner);
    expect(shown).toHaveLength(2);
  });
});

describe("describeCardProperty", () => {
  it("shows the name and the value", () => {
    expect(
      describeCardProperty(makeProperty({ key: "Owner", type: "text", value: "Sam" })),
    ).toBe("Owner: Sam");
    expect(
      describeCardProperty(makeProperty({ key: "Due", type: "date", value: "2026-11-01" })),
    ).toBe("Due: 2026-11-01");
  });

  it("shows a number, zero included", () => {
    expect(
      describeCardProperty(makeProperty({ key: "Points", type: "number", value: 0 })),
    ).toBe("Points: 0");
  });

  it("shows nothing for an empty value or an unchecked box", () => {
    expect(describeCardProperty(makeProperty({ type: "text", value: null }))).toBeNull();
    expect(describeCardProperty(makeProperty({ type: "text", value: "" }))).toBeNull();
    expect(describeCardProperty(makeProperty({ type: "checkbox", value: false }))).toBeNull();
  });

  it("lists a multi-select's choices", () => {
    expect(
      describeCardProperty(
        makeProperty({
          key: "Tags",
          type: "multiSelect",
          value: ["B", "A"],
          options: ["A", "B"],
        }),
      ),
    ).toBe("Tags: A, B");
    expect(
      describeCardProperty(makeProperty({ key: "Tags", type: "multiSelect", value: null })),
    ).toBeNull();
  });

  it("shows only the host of a URL", () => {
    expect(
      describeCardProperty(
        makeProperty({ key: "Source", type: "url", value: "https://www.example.com/path" }),
      ),
    ).toBe("Source: example.com");
  });

  it("shows a checked box as its name alone", () => {
    expect(
      describeCardProperty(makeProperty({ key: "Reviewed", type: "checkbox", value: true })),
    ).toBe("Reviewed");
  });
});

describe("isBoardColumnId and findDropColumn", () => {
  const columns = buildBoardColumns(
    [a, b],
    [status("a", "Todo", ["Todo", "Done"]), status("b", "Done", ["Todo", "Done"])],
    "Status",
  );

  it("tells a column id from a page id", () => {
    expect(isBoardColumnId(boardColumnId("Todo"))).toBe(true);
    expect(isBoardColumnId(NO_VALUE_COLUMN_ID)).toBe(true);
    expect(isBoardColumnId("a")).toBe(false);
  });

  it("finds a column by its own id", () => {
    expect(findDropColumn(columns, boardColumnId("Done"))?.value).toBe("Done");
  });

  it("finds the column that holds a card dropped on", () => {
    expect(findDropColumn(columns, "a")?.value).toBe("Todo");
    expect(findDropColumn(columns, "b")?.value).toBe("Done");
  });

  it("finds nothing for an unknown target or no target", () => {
    expect(findDropColumn(columns, "gone")).toBeUndefined();
    expect(findDropColumn(columns, null)).toBeUndefined();
    expect(findDropColumn(columns, undefined)).toBeUndefined();
  });
});

describe("resolveBoardSort", () => {
  const columns = [
    { key: "Due", type: "date" as const },
    { key: "Status", type: "select" as const },
  ];

  it("returns the column and the direction of a stored sort", () => {
    expect(resolveBoardSort({ key: "Due", direction: "desc" }, columns)).toEqual({
      column: columns[0],
      direction: "desc",
    });
  });

  it("ignores no sort, and a sort on a column that no longer exists", () => {
    expect(resolveBoardSort(null, columns)).toBeNull();
    expect(resolveBoardSort({ key: "Gone", direction: "asc" }, columns)).toBeNull();
  });
});

describe("reorderPages", () => {
  const d = makePage({ id: "d", title: "D" });
  const ids = (pages: ReturnType<typeof reorderPages>) => pages.map((page) => page.id);

  it("puts the page at an index among the others", () => {
    expect(ids(reorderPages([a, b, c, d], "a", 2))).toEqual(["b", "c", "a", "d"]);
    expect(ids(reorderPages([a, b, c, d], "d", 0))).toEqual(["d", "a", "b", "c"]);
  });

  it("clamps an index that is out of range", () => {
    expect(ids(reorderPages([a, b, c], "a", 99))).toEqual(["b", "c", "a"]);
    expect(ids(reorderPages([a, b, c], "c", -3))).toEqual(["c", "a", "b"]);
  });

  it("returns the same list for a page that is not in it, and never changes its input", () => {
    const list = [a, b];
    expect(reorderPages(list, "gone", 0)).toBe(list);
    reorderPages(list, "a", 1);
    expect(ids(list)).toEqual(["a", "b"]);
  });
});

describe("dropIndexWithinColumn", () => {
  const d = makePage({ id: "d", title: "D" });
  const rows = [a, b, c, d];
  /** What moving to the returned index does to the rows. */
  const after = (index: number | null, pageId: string) =>
    reorderPages(rows, pageId, index ?? 0).map((page) => page.id);

  it("puts a card after the one it moves down onto", () => {
    expect(after(dropIndexWithinColumn(rows, [a, c], "a", "c"), "a")).toEqual([
      "b",
      "c",
      "a",
      "d",
    ]);
  });

  it("puts a card before the one it moves up onto", () => {
    expect(after(dropIndexWithinColumn(rows, [a, c], "c", "a"), "c")).toEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
  });

  it("works on neighbours that sit next to each other in the rows", () => {
    expect(after(dropIndexWithinColumn(rows, rows, "b", "c"), "b")).toEqual([
      "a",
      "c",
      "b",
      "d",
    ]);
    expect(after(dropIndexWithinColumn(rows, rows, "c", "b"), "c")).toEqual([
      "a",
      "c",
      "b",
      "d",
    ]);
  });

  it("moves a card to either end of the column", () => {
    expect(after(dropIndexWithinColumn(rows, rows, "a", "d"), "a")).toEqual([
      "b",
      "c",
      "d",
      "a",
    ]);
    expect(after(dropIndexWithinColumn(rows, rows, "d", "a"), "d")).toEqual([
      "d",
      "a",
      "b",
      "c",
    ]);
  });

  it("is null when nothing changes or a card is not in the column", () => {
    expect(dropIndexWithinColumn(rows, [a, c], "a", "a")).toBeNull();
    expect(dropIndexWithinColumn(rows, [a, c], "a", "b")).toBeNull();
    expect(dropIndexWithinColumn(rows, [a, c], "b", "c")).toBeNull();
  });
});

describe("planNewChoices", () => {
  const current = ["Todo", "Doing", "Done"];

  it("returns a cleaned name", () => {
    expect(planNewChoices(current, "  In   review ")).toEqual({ choices: ["In review"] });
  });

  it("takes several names separated by commas, Arabic comma included", () => {
    expect(planNewChoices(current, "Review, Blocked، Later")).toEqual({
      choices: ["Review", "Blocked", "Later"],
    });
  });

  it("keeps only the names the board does not have, whatever their case", () => {
    expect(planNewChoices(current, "done, Review")).toEqual({ choices: ["Review"] });
  });

  it("refuses an empty name", () => {
    expect(planNewChoices(current, "")).toEqual({ error: "empty" });
    expect(planNewChoices(current, " , ، ")).toEqual({ error: "empty" });
  });

  it("refuses a name the board already has", () => {
    expect(planNewChoices(current, "DOING")).toEqual({ error: "duplicate" });
  });

  it("refuses names that would pass the limit, and accepts the last one that fits", () => {
    const full = Array.from({ length: MAX_OPTIONS }, (_, index) => `Choice ${index}`);
    const almost = full.slice(0, MAX_OPTIONS - 1);

    expect(planNewChoices(full, "One more")).toEqual({ error: "limit" });
    expect(planNewChoices(almost, "One more")).toEqual({ choices: ["One more"] });
    expect(planNewChoices(almost, "One more, Two more")).toEqual({ error: "limit" });
  });
});

describe("buildCardDetails", () => {
  const owner = (pageId: string, value: string | null) =>
    makeProperty({ pageId, key: "Owner", type: "text", value });
  const points = (pageId: string, value: number | null) =>
    makeProperty({ pageId, key: "Points", type: "number", value });

  it("writes the chosen properties of a page in the order they were chosen", () => {
    const details = buildCardDetails([owner("a", "Sam"), points("a", 3)], ["Points", "Owner"]);
    expect(details("a")).toEqual(["Points: 3", "Owner: Sam"]);
  });

  it("leaves out empty values and properties a page does not have", () => {
    const details = buildCardDetails([owner("a", null), points("b", 5)], ["Owner", "Points"]);
    expect(details("a")).toEqual([]);
    expect(details("b")).toEqual(["Points: 5"]);
    expect(details("unknown")).toEqual([]);
  });

  it("keeps two pages' values apart", () => {
    const details = buildCardDetails([owner("a", "Sam"), owner("b", "Lee")], ["Owner"]);
    expect(details("a")).toEqual(["Owner: Sam"]);
    expect(details("b")).toEqual(["Owner: Lee"]);
  });

  it("writes a relation with the titles of its pages when it can look them up", () => {
    const project = makeProperty({
      pageId: "a",
      key: "Project",
      type: "relation",
      value: ["p1", "p2", "gone"],
    });
    const titles: Record<string, string> = { p1: "Alpha", p2: "Beta" };
    const details = buildCardDetails([project], ["Project"], (id) => titles[id] ?? null);
    expect(details("a")).toEqual(["Project: Alpha, Beta"]);
    expect(buildCardDetails([project], ["Project"])("a")).toEqual([]);
  });

  it("shows nothing when no property is chosen", () => {
    expect(buildCardDetails([owner("a", "Sam")], [])("a")).toEqual([]);
  });
});
