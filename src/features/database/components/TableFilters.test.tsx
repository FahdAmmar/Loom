import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TableFilters } from "@/features/database/components/TableFilters";
import type { DerivedColumn, TableFilter } from "@/features/database/tableUtils";
import { usePageStore } from "@/stores/usePageStore";
import { makePage, makeProperty } from "@/test/fixtures";

const alpha = makePage({ id: "alpha", title: "Alpha" });
const beta = makePage({ id: "beta", title: "Beta" });
const unused = makePage({ id: "unused", title: "Not in the column" });

const columns: DerivedColumn[] = [
  { key: "Project", type: "relation" },
  { key: "Status", type: "select" },
];
const properties = [
  makeProperty({ pageId: "r1", key: "Project", type: "relation", value: ["beta", "alpha"] }),
  makeProperty({ pageId: "r2", key: "Project", type: "relation", value: ["alpha", "gone"] }),
];

beforeEach(() => {
  usePageStore.setState({
    pagesById: Object.fromEntries([alpha, beta, unused].map((p) => [p.id, p])),
    hasLoaded: true,
  });
});

afterEach(() => {
  cleanup();
  usePageStore.setState({ pagesById: {}, hasLoaded: false });
});

function setup(filters: TableFilter[]) {
  const onChange = vi.fn();
  render(
    <TableFilters
      columns={columns}
      properties={properties}
      filters={filters}
      onChange={onChange}
    />,
  );
  return onChange;
}

const projectFilter: TableFilter = {
  id: "f1",
  key: "Project",
  operator: "contains",
  value: "",
};

describe("TableFilters on a relation column", () => {
  it("picks the page from the pages the column points at, not from every page", () => {
    setup([projectFilter]);
    const value = screen.getByRole("combobox", { name: "Filter value" });
    const labels = within(value)
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(labels).toEqual(["Choose a page", "Beta", "Alpha"]);
  });

  it("stores the page's id as the filter's value", () => {
    const onChange = setup([projectFilter]);
    fireEvent.change(screen.getByRole("combobox", { name: "Filter value" }), {
      target: { value: "alpha" },
    });
    expect(onChange).toHaveBeenCalledWith([{ ...projectFilter, value: "alpha" }]);
  });

  it("keeps a saved page that is gone visible, so the filter can be changed or removed", () => {
    setup([{ ...projectFilter, value: "gone" }]);
    const value = screen.getByRole("combobox", { name: "Filter value" });
    expect(value).toHaveValue("gone");
    expect(
      within(value).getByRole("option", { name: "Page not available" }),
    ).toBeInTheDocument();
  });

  it("needs no page for the empty checks", () => {
    setup([{ ...projectFilter, operator: "isEmpty" }]);
    expect(screen.queryByRole("combobox", { name: "Filter value" })).not.toBeInTheDocument();
  });

  it("clears the page when the filter moves to another column", () => {
    const onChange = setup([{ ...projectFilter, value: "alpha" }]);
    fireEvent.change(screen.getByRole("combobox", { name: "Filter field" }), {
      target: { value: "Status" },
    });
    expect(onChange).toHaveBeenCalledWith([
      { ...projectFilter, key: "Status", operator: "equals", value: "" },
    ]);
  });

  it("still uses a text field for other columns", () => {
    setup([{ id: "f2", key: "Status", operator: "equals", value: "" }]);
    expect(screen.getByRole("textbox", { name: "Filter value" })).toBeInTheDocument();
  });
});
