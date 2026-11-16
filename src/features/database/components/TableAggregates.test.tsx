import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TableAggregates } from "@/features/database/components/TableAggregates";
import type { AggregateKind, DerivedColumn } from "@/features/database/tableUtils";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makePage, makeProperty } from "@/test/fixtures";

const COST: DerivedColumn = { key: "Cost", type: "number" };
const DONE: DerivedColumn = { key: "Done", type: "checkbox" };
const OWNER: DerivedColumn = { key: "Owner", type: "text" };

const PAGES = [makePage({ id: "a" }), makePage({ id: "b" }), makePage({ id: "c" })];
const PROPERTIES = [
  makeProperty({ pageId: "a", key: "Cost", type: "number", value: 4 }),
  makeProperty({ pageId: "b", key: "Cost", type: "number", value: 11 }),
  makeProperty({ pageId: "a", key: "Done", type: "checkbox", value: true }),
  makeProperty({ pageId: "b", key: "Done", type: "checkbox", value: false }),
  makeProperty({ pageId: "a", key: "Owner", type: "text", value: "Sam" }),
];

function renderFooter(
  aggregates: Record<string, AggregateKind> = {},
  props: Partial<React.ComponentProps<typeof TableAggregates>> = {},
) {
  const onChange = vi.fn();
  const view = render(
    <table>
      <TableAggregates
        rows={PAGES}
        properties={PROPERTIES}
        columns={[COST, DONE, OWNER]}
        aggregates={aggregates}
        onChange={onChange}
        {...props}
      />
    </table>,
  );
  return { onChange, ...view };
}

afterEach(() => {
  cleanup();
  useSettingsStore.getState().setDirection("ltr");
});

describe("TableAggregates", () => {
  it("shows how many rows are on screen", () => {
    renderFooter();
    expect(screen.getByRole("rowheader")).toHaveTextContent("3 rows");
  });

  it("says one row in the singular", () => {
    renderFooter({}, { rows: [PAGES[0]] });
    expect(screen.getByRole("rowheader")).toHaveTextContent("1 row");
  });

  it("shows no result until a summary is chosen", () => {
    renderFooter();
    for (const select of screen.getAllByRole("combobox")) {
      expect((select as HTMLSelectElement).value).toBe("none");
    }
    expect(screen.queryByText("15")).toBeNull();
  });

  it("offers each column only the summaries that fit its type", () => {
    renderFooter();
    const options = (name: string) =>
      within(screen.getByLabelText(name))
        .getAllByRole("option")
        .map((option) => option.textContent);

    expect(options("Calculate Cost")).toEqual([
      "Calculate",
      "Count values",
      "Count empty",
      "Sum",
      "Average",
      "Minimum",
      "Maximum",
    ]);
    expect(options("Calculate Owner")).toEqual(["Calculate", "Count values", "Count empty"]);
    expect(options("Calculate Done")).toEqual(["Calculate", "Percent checked"]);
  });

  it("asks to save the choice for the column, keeping the other columns' choices", () => {
    const { onChange } = renderFooter({ Owner: "count" });
    fireEvent.change(screen.getByLabelText("Calculate Cost"), { target: { value: "sum" } });
    expect(onChange).toHaveBeenCalledWith({ Owner: "count", Cost: "sum" });
  });

  it("removes the entry when the choice goes back to none", () => {
    const { onChange } = renderFooter({ Cost: "sum", Owner: "count" });
    fireEvent.change(screen.getByLabelText("Calculate Cost"), { target: { value: "none" } });
    expect(onChange).toHaveBeenCalledWith({ Owner: "count" });
  });

  it("shows the summaries of the rows it is given", () => {
    renderFooter({ Cost: "sum", Owner: "empty", Done: "percentChecked" });
    expect(screen.getByText("15")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("33%")).toBeInTheDocument();
  });

  it("follows the rows when they change, as a filter does", () => {
    const { rerender } = renderFooter({ Cost: "sum" });
    expect(screen.getByText("15")).toBeInTheDocument();

    rerender(
      <table>
        <TableAggregates
          rows={[PAGES[1]]}
          properties={PROPERTIES}
          columns={[COST, DONE, OWNER]}
          aggregates={{ Cost: "sum" }}
          onChange={() => {}}
        />
      </table>,
    );
    expect(screen.getByText("11")).toBeInTheDocument();
  });

  it("shows a dash when there is nothing to average", () => {
    renderFooter({ Cost: "average" }, { rows: [PAGES[2]] });
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("ignores a stored summary that does not fit the column's type", () => {
    renderFooter({ Owner: "sum", Done: "average" });
    expect((screen.getByLabelText("Calculate Owner") as HTMLSelectElement).value).toBe("none");
    expect((screen.getByLabelText("Calculate Done") as HTMLSelectElement).value).toBe("none");
  });

  it("keeps Latin digits when the interface is Arabic", () => {
    useSettingsStore.getState().setDirection("rtl");
    renderFooter({ Cost: "sum" });
    expect(screen.getByText("15")).toBeInTheDocument();
    expect(screen.getByLabelText("احسب Cost")).toBeInTheDocument();
  });

  it("has no accessibility violations", async () => {
    const { container } = renderFooter({ Cost: "sum" });
    await expectNoA11yViolations(container);
  });
});
