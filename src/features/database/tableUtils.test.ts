import { describe, expect, it } from "vitest";

import {
  AGGREGATE_KINDS,
  aggregate,
  aggregatesForType,
  columnValues,
  comparePropertyValues,
  deriveTableColumns,
  effectiveAggregate,
  filterPages,
  formatAggregate,
  groupPagesByColumn,
  operatorNeedsValue,
  operatorsForType,
  sortPagesByColumn,
  TITLE_FILTER_KEY,
  type DerivedColumn,
  type TableFilter,
} from "@/features/database/tableUtils";
import { makePage } from "@/test/fixtures";
import type { Page, PageProperty, PagePropertyType } from "@/types/entities";

function makeProperty(overrides: Partial<PageProperty> = {}): PageProperty {
  return {
    id: `prop-${Math.random()}`,
    pageId: "page-1",
    key: "Status",
    type: "text",
    value: null,
    ...overrides,
  };
}

describe("deriveTableColumns", () => {
  it("returns one column per distinct key, alphabetically sorted", () => {
    const columns = deriveTableColumns([
      makeProperty({ key: "Status", type: "select" }),
      makeProperty({ key: "Due date", type: "date" }),
    ]);
    expect(columns).toEqual([
      { key: "Due date", type: "date" },
      { key: "Status", type: "select" },
    ]);
  });

  it("de-duplicates the same key across multiple pages", () => {
    const columns = deriveTableColumns([
      makeProperty({ pageId: "page-1", key: "Status" }),
      makeProperty({ pageId: "page-2", key: "Status" }),
    ]);
    expect(columns).toHaveLength(1);
  });

  it("keeps the type from whichever property was seen first for a given key", () => {
    const columns = deriveTableColumns([
      makeProperty({ pageId: "page-1", key: "Status", type: "select" }),
      makeProperty({ pageId: "page-2", key: "Status", type: "text" }),
    ]);
    expect(columns).toEqual([{ key: "Status", type: "select" }]);
  });

  it("returns an empty array for no properties", () => {
    expect(deriveTableColumns([])).toEqual([]);
  });
});

describe("comparePropertyValues", () => {
  it("compares numbers numerically", () => {
    expect(comparePropertyValues(2, 10)).toBeLessThan(0);
  });

  it("compares booleans as 0/1", () => {
    expect(comparePropertyValues(false, true)).toBeLessThan(0);
  });

  it("compares strings alphabetically", () => {
    expect(comparePropertyValues("apple", "banana")).toBeLessThan(0);
  });

  it("compares ISO date strings correctly as strings", () => {
    expect(comparePropertyValues("2026-01-01", "2026-06-15")).toBeLessThan(0);
  });

  it("sorts null after a real value", () => {
    expect(comparePropertyValues(null, "anything")).toBeGreaterThan(0);
    expect(comparePropertyValues("anything", null)).toBeLessThan(0);
  });

  it("treats two nulls as equal", () => {
    expect(comparePropertyValues(null, null)).toBe(0);
  });
});

describe("sortPagesByColumn", () => {
  const column = { key: "Priority", type: "number" as const };
  const high = makePage({ id: "page-high", title: "High" });
  const low = makePage({ id: "page-low", title: "Low" });
  const missing = makePage({ id: "page-missing", title: "No priority set" });
  const properties: PageProperty[] = [
    makeProperty({ pageId: high.id, key: "Priority", type: "number", value: 10 }),
    makeProperty({ pageId: low.id, key: "Priority", type: "number", value: 1 }),
  ];

  it("sorts ascending by the column's value", () => {
    const sorted = sortPagesByColumn([high, low, missing], properties, column, "asc");
    expect(sorted.map((p) => p.id)).toEqual(["page-low", "page-high", "page-missing"]);
  });

  it("sorts descending by the column's value, without moving missing values to the top", () => {
    const sorted = sortPagesByColumn([high, low, missing], properties, column, "desc");
    expect(sorted.map((p) => p.id)).toEqual(["page-high", "page-low", "page-missing"]);
  });

  it("puts every page last when none of them have the column's value", () => {
    const sorted = sortPagesByColumn([high, low], [], column, "asc");
    expect(sorted).toHaveLength(2);
  });
});

describe("filterPages", () => {
  const a = makePage({ id: "a", title: "Alpha launch" });
  const b = makePage({ id: "b", title: "Beta" });
  const c = makePage({ id: "c", title: "Gamma" });
  const pages = [a, b, c];
  const prop = (
    pageId: string,
    key: string,
    type: PagePropertyType,
    value: PageProperty["value"],
  ) => ({ id: `${pageId}-${key}`, pageId, key, type, value }) as PageProperty;
  const properties = [
    prop("a", "Status", "select", "Done"),
    prop("b", "Status", "select", "Todo"),
    prop("a", "Points", "number", 5),
    prop("b", "Points", "number", 12),
    prop("a", "Due", "date", "2026-10-01"),
    prop("b", "Due", "date", "2026-12-01"),
    prop("a", "Shipped", "checkbox", true),
    prop("b", "Shipped", "checkbox", false),
  ];
  const columns = deriveTableColumns(properties);
  const filter = (key: string, operator: TableFilter["operator"], value = ""): TableFilter => ({
    id: `${key}-${operator}`,
    key,
    operator,
    value,
  });
  const ids = (result: Page[]) => result.map((p) => p.id);

  it("returns every page when there are no filters", () => {
    expect(filterPages(pages, properties, columns, [])).toBe(pages);
  });

  it("matches the Name column case-insensitively", () => {
    const result = filterPages(pages, properties, columns, [
      filter(TITLE_FILTER_KEY, "contains", "LAUNCH"),
    ]);
    expect(ids(result)).toEqual(["a"]);
  });

  it("filters select values, treating a missing value as not equal", () => {
    expect(
      ids(filterPages(pages, properties, columns, [filter("Status", "equals", "done")])),
    ).toEqual(["a"]);
    expect(
      ids(filterPages(pages, properties, columns, [filter("Status", "notEquals", "Done")])),
    ).toEqual(["b", "c"]);
  });

  it("compares numbers numerically, not alphabetically", () => {
    expect(ids(filterPages(pages, properties, columns, [filter("Points", "gt", "9")]))).toEqual(
      ["b"],
    );
    expect(ids(filterPages(pages, properties, columns, [filter("Points", "lt", "9")]))).toEqual(
      ["a"],
    );
  });

  it("compares ISO dates", () => {
    expect(
      ids(filterPages(pages, properties, columns, [filter("Due", "lt", "2026-11-01")])),
    ).toEqual(["a"]);
  });

  it("handles empty and checkbox operators", () => {
    expect(ids(filterPages(pages, properties, columns, [filter("Status", "isEmpty")]))).toEqual(
      ["c"],
    );
    expect(
      ids(filterPages(pages, properties, columns, [filter("Shipped", "checked")])),
    ).toEqual(["a"]);
    expect(
      ids(filterPages(pages, properties, columns, [filter("Shipped", "unchecked")])),
    ).toEqual(["b", "c"]);
  });

  it("combines filters with AND", () => {
    const result = filterPages(pages, properties, columns, [
      filter("Points", "gt", "1"),
      filter("Status", "equals", "Todo"),
    ]);
    expect(ids(result)).toEqual(["b"]);
  });

  it("ignores filters that are still incomplete or point at a removed column", () => {
    const result = filterPages(pages, properties, columns, [
      filter("Status", "equals", ""),
      filter("Points", "gt", "abc"),
      filter("Gone", "equals", "x"),
    ]);
    expect(result).toBe(pages);
  });
});

describe("operatorsForType", () => {
  it("offers value-free operators for checkboxes only", () => {
    expect(operatorsForType("checkbox")).toEqual(["checked", "unchecked"]);
    expect(operatorNeedsValue("checked")).toBe(false);
    expect(operatorNeedsValue("contains")).toBe(true);
  });
});

describe("groupPagesByColumn", () => {
  const column: DerivedColumn = { key: "Status", type: "select" };
  const pages = [
    makePage({ id: "a" }),
    makePage({ id: "b" }),
    makePage({ id: "c" }),
    makePage({ id: "d" }),
  ];
  const prop = (pageId: string, value: PageProperty["value"]): PageProperty => ({
    id: `p-${pageId}`,
    pageId,
    key: "Status",
    type: "select",
    value,
  });

  it("groups by value, alphabetically, with empty values last", () => {
    const groups = groupPagesByColumn(
      pages,
      [prop("a", "Todo"), prop("b", "Done"), prop("c", "Todo")],
      column,
    );
    expect(groups.map((g) => g.value)).toEqual(["Done", "Todo", null]);
    expect(groups[1].pages.map((p) => p.id)).toEqual(["a", "c"]);
    expect(groups[2].pages.map((p) => p.id)).toEqual(["d"]);
  });

  it("treats an empty string like a missing value", () => {
    const groups = groupPagesByColumn(pages, [prop("a", ""), prop("b", null)], column);
    expect(groups).toHaveLength(1);
    expect(groups[0].value).toBeNull();
    expect(groups[0].pages).toHaveLength(4);
  });

  it("orders number groups numerically", () => {
    const numeric: DerivedColumn = { key: "Status", type: "number" };
    const groups = groupPagesByColumn(
      pages.slice(0, 3),
      [prop("a", 10), prop("b", 2), prop("c", 10)],
      numeric,
    );
    expect(groups.map((g) => g.value)).toEqual([2, 10]);
  });
});

describe("aggregate", () => {
  it("counts the cells that hold something, and the ones that do not", () => {
    const values = ["a", "", null, "b", 0, false];
    expect(aggregate(values, "count")).toBe(4);
    expect(aggregate(values, "empty")).toBe(2);
  });

  it("handles no rows at all", () => {
    expect(aggregate([], "count")).toBe(0);
    expect(aggregate([], "empty")).toBe(0);
    expect(aggregate([], "sum")).toBe(0);
    expect(aggregate([], "average")).toBeNull();
    expect(aggregate([], "min")).toBeNull();
    expect(aggregate([], "max")).toBeNull();
    expect(aggregate([], "percentChecked")).toBeNull();
  });

  it("sums, averages and finds the extremes of the numbers, ignoring everything else", () => {
    const values = [4, null, 10, "n/a", Number.NaN, 1, true];
    expect(aggregate(values, "sum")).toBe(15);
    expect(aggregate(values, "average")).toBe(5);
    expect(aggregate(values, "min")).toBe(1);
    expect(aggregate(values, "max")).toBe(10);
  });

  it("works with a single value", () => {
    expect(aggregate([7], "sum")).toBe(7);
    expect(aggregate([7], "average")).toBe(7);
    expect(aggregate([7], "min")).toBe(7);
    expect(aggregate([7], "max")).toBe(7);
  });

  it("handles negative numbers and zero", () => {
    expect(aggregate([-3, 0, 3], "min")).toBe(-3);
    expect(aggregate([-3, 0, 3], "sum")).toBe(0);
  });

  it("gives null for number summaries when no cell holds a number", () => {
    expect(aggregate([null, "x", ""], "average")).toBeNull();
    expect(aggregate([null, "x", ""], "max")).toBeNull();
    expect(aggregate([null, "x", ""], "sum")).toBe(0);
  });

  it("takes the share of checked rows, counting a row with no value as unchecked", () => {
    expect(aggregate([true, false, null, true], "percentChecked")).toBe(0.5);
    expect(aggregate([false, false], "percentChecked")).toBe(0);
    expect(aggregate([true], "percentChecked")).toBe(1);
  });

  it("gives null for no summary", () => {
    expect(aggregate([1, 2], "none")).toBeNull();
  });
});

describe("aggregatesForType and effectiveAggregate", () => {
  it("offers every column the choice of no summary first", () => {
    for (const type of [
      "text",
      "number",
      "date",
      "select",
      "multiSelect",
      "url",
      "checkbox",
    ] as const) {
      expect(aggregatesForType(type)[0]).toBe("none");
    }
  });

  it("offers only the kinds that mean something for the type", () => {
    expect(aggregatesForType("number")).toEqual(
      expect.arrayContaining(["sum", "average", "min", "max"]),
    );
    expect(aggregatesForType("text")).toEqual(["none", "count", "empty"]);
    expect(aggregatesForType("checkbox")).toEqual(["none", "percentChecked"]);
  });

  it("lists every kind for some type", () => {
    const offered = new Set(
      (["text", "number", "date", "select", "multiSelect", "url", "checkbox"] as const).flatMap(
        aggregatesForType,
      ),
    );
    expect([...offered].sort()).toEqual([...AGGREGATE_KINDS].sort());
  });

  it("ignores a stored choice that does not fit the column's type", () => {
    expect(effectiveAggregate("sum", "number")).toBe("sum");
    expect(effectiveAggregate("sum", "text")).toBe("none");
    expect(effectiveAggregate("percentChecked", "number")).toBe("none");
    expect(effectiveAggregate(undefined, "number")).toBe("none");
  });
});

describe("columnValues", () => {
  const pages = [makePage({ id: "a" }), makePage({ id: "b" }), makePage({ id: "c" })];

  it("gives one value per page, null where the page has no such property", () => {
    const properties = [
      makeProperty({ pageId: "a", key: "Cost", type: "number", value: 5 }),
      makeProperty({ pageId: "c", key: "Cost", type: "number", value: 7 }),
      makeProperty({ pageId: "b", key: "Other", value: "x" }),
    ];
    expect(columnValues(pages, properties, "Cost")).toEqual([5, null, 7]);
  });

  it("follows the order and the subset of the pages it is given (filters and sort)", () => {
    const properties = [
      makeProperty({ pageId: "a", key: "Cost", type: "number", value: 5 }),
      makeProperty({ pageId: "c", key: "Cost", type: "number", value: 7 }),
    ];
    expect(columnValues([pages[2], pages[0]], properties, "Cost")).toEqual([7, 5]);
  });
});

describe("formatAggregate", () => {
  it("shows a dash when there is nothing to show", () => {
    expect(formatAggregate("average", null, "en")).toBe("—");
  });

  it("rounds to two decimals and groups thousands", () => {
    expect(formatAggregate("sum", 1234.5678, "en")).toBe("1,234.57");
    expect(formatAggregate("sum", 0.1 + 0.2, "en")).toBe("0.3");
  });

  it("writes a percentage without decimals", () => {
    expect(formatAggregate("percentChecked", 2 / 3, "en")).toBe("67%");
  });

  it("keeps Latin digits in Arabic, like the rest of the app", () => {
    expect(formatAggregate("sum", 1234, "ar")).toMatch(/^1.234$/);
    expect(formatAggregate("percentChecked", 0.5, "ar")).toMatch(/50/);
  });
});

describe("multi-select and URL columns", () => {
  const a = makePage({ id: "a", title: "A" });
  const b = makePage({ id: "b", title: "B" });
  const c = makePage({ id: "c", title: "C" });
  const d = makePage({ id: "d", title: "D" });
  const tagColumn: DerivedColumn = { key: "Tags", type: "multiSelect" };
  const tag = (pageId: string, value: PageProperty["value"]): PageProperty =>
    makeProperty({ id: `tag-${pageId}`, pageId, key: "Tags", type: "multiSelect", value });
  const link = (pageId: string, value: PageProperty["value"]): PageProperty =>
    makeProperty({ id: `link-${pageId}`, pageId, key: "Source", type: "url", value });
  const ids = (result: Page[]) => result.map((page) => page.id);
  const filter = (key: string, operator: TableFilter["operator"], value = ""): TableFilter => ({
    id: `${key}-${operator}`,
    key,
    operator,
    value,
  });

  it("offers contains and the empty checks, and no more", () => {
    expect(operatorsForType("multiSelect")).toEqual(["contains", "isEmpty", "isNotEmpty"]);
    expect(operatorsForType("url")).toEqual(["contains", "isEmpty", "isNotEmpty"]);
  });

  it("sorts a multi-select by its first choice, with no choice last in both directions", () => {
    const properties = [tag("a", ["Zeta", "Alpha"]), tag("b", ["Beta"]), tag("c", null)];
    expect(ids(sortPagesByColumn([a, b, c], properties, tagColumn, "asc"))).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(ids(sortPagesByColumn([a, b, c], properties, tagColumn, "desc"))).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("treats an empty list like no value when sorting and grouping", () => {
    const properties = [tag("a", ["x"]), tag("b", [])];
    expect(ids(sortPagesByColumn([b, a], properties, tagColumn, "asc"))).toEqual(["a", "b"]);
    const groups = groupPagesByColumn([a, b], properties, tagColumn);
    expect(groups.map((group) => group.value)).toEqual(["x", null]);
  });

  it("groups a multi-select by its first choice", () => {
    const groups = groupPagesByColumn(
      [a, b, c, d],
      [tag("a", ["Work", "Home"]), tag("b", ["Home"]), tag("c", ["Work"])],
      tagColumn,
    );
    expect(groups.map((group) => group.value)).toEqual(["Home", "Work", null]);
    expect(groups[1]?.pages.map((page) => page.id)).toEqual(["a", "c"]);
  });

  it("filters a multi-select when any one choice contains the text", () => {
    const properties = [tag("a", ["Work", "Urgent"]), tag("b", ["Home"]), tag("c", null)];
    const columns = deriveTableColumns(properties);
    expect(
      ids(filterPages([a, b, c], properties, columns, [filter("Tags", "contains", "urg")])),
    ).toEqual(["a"]);
    expect(
      ids(filterPages([a, b, c], properties, columns, [filter("Tags", "isEmpty")])),
    ).toEqual(["c"]);
    expect(
      ids(filterPages([a, b, c], properties, columns, [filter("Tags", "isNotEmpty")])),
    ).toEqual(["a", "b"]);
  });

  it("treats an empty list as empty for the empty filters", () => {
    const properties = [tag("a", []), tag("b", ["x"])];
    const columns = deriveTableColumns(properties);
    expect(ids(filterPages([a, b], properties, columns, [filter("Tags", "isEmpty")]))).toEqual([
      "a",
    ]);
  });

  it("filters a URL by the text it contains", () => {
    const properties = [link("a", "https://example.com/docs"), link("b", "https://other.org")];
    const columns = deriveTableColumns(properties);
    expect(
      ids(filterPages([a, b], properties, columns, [filter("Source", "contains", "EXAMPLE")])),
    ).toEqual(["a"]);
  });

  it("counts filled and empty cells in the footer summaries", () => {
    expect(aggregate([["x"], ["y", "z"], null, []], "count")).toBe(2);
    expect(aggregate([["x"], null, []], "empty")).toBe(2);
    expect(aggregate(["https://a.com", null, ""], "count")).toBe(1);
  });

  it("compares lists by their first choice", () => {
    expect(comparePropertyValues(["a", "z"], ["b"])).toBeLessThan(0);
    expect(comparePropertyValues([], ["b"])).toBeGreaterThan(0);
    expect(comparePropertyValues([], null)).toBe(0);
  });
});

describe("relation columns", () => {
  const a = makePage({ id: "a", title: "A" });
  const b = makePage({ id: "b", title: "B" });
  const c = makePage({ id: "c", title: "C" });
  const column: DerivedColumn = { key: "Project", type: "relation" };
  const project = (pageId: string, value: PageProperty["value"]): PageProperty =>
    makeProperty({ id: `project-${pageId}`, pageId, key: "Project", type: "relation", value });
  const filter = (operator: TableFilter["operator"], value = ""): TableFilter => ({
    id: `project-${operator}`,
    key: "Project",
    operator,
    value,
  });
  const ids = (result: Page[]) => result.map((page) => page.id);

  it("offers contains and the empty checks, and summaries of none, count and empty", () => {
    expect(operatorsForType("relation")).toEqual(["contains", "isEmpty", "isNotEmpty"]);
    expect(aggregatesForType("relation")).toEqual(["none", "count", "empty"]);
  });

  it("filters by one page id: a row matches when that page is one of its pages", () => {
    const properties = [project("a", ["p1", "p2"]), project("b", ["p2"]), project("c", null)];
    const pages = [a, b, c];
    expect(ids(filterPages(pages, properties, [column], [filter("contains", "p1")]))).toEqual([
      "a",
    ]);
    expect(ids(filterPages(pages, properties, [column], [filter("contains", "p2")]))).toEqual([
      "a",
      "b",
    ]);
  });

  it("matches the id exactly, not as part of another id or in another letter case", () => {
    const properties = [project("a", ["page-12"])];
    expect(filterPages([a], properties, [column], [filter("contains", "page-1")])).toEqual([]);
    expect(filterPages([a], properties, [column], [filter("contains", "PAGE-12")])).toEqual([]);
    expect(filterPages([a], properties, [column], [filter("contains", "page-12")])).toEqual([
      a,
    ]);
  });

  it("separates rows with and without pages", () => {
    const properties = [project("a", ["p1"]), project("b", null)];
    const pages = [a, b, c];
    expect(ids(filterPages(pages, properties, [column], [filter("isEmpty")]))).toEqual([
      "b",
      "c",
    ]);
    expect(ids(filterPages(pages, properties, [column], [filter("isNotEmpty")]))).toEqual([
      "a",
    ]);
  });

  it("counts a row with at least one page as filled in a summary", () => {
    const values = columnValues(
      [a, b, c],
      [project("a", ["p1"]), project("b", null)],
      "Project",
    );
    expect(aggregate(values, "count")).toBe(1);
    expect(aggregate(values, "empty")).toBe(2);
  });
});
