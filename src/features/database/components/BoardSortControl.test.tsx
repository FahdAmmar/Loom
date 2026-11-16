import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BoardSortControl } from "@/features/database/components/BoardSortControl";

afterEach(cleanup);

const columns = [
  { key: "Due", type: "date" as const },
  { key: "Owner", type: "text" as const },
  { key: "Status", type: "select" as const },
];

describe("BoardSortControl", () => {
  it("offers page order and every property, with page order chosen while there is no sort", () => {
    render(<BoardSortControl columns={columns} sort={null} onChange={vi.fn()} />);

    const picker = screen.getByLabelText("Sort by");

    expect(
      within(picker)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Page order", "Due", "Owner", "Status"]);
    expect(picker).toHaveValue("");
  });

  it("has no direction button while there is no sort", () => {
    render(<BoardSortControl columns={columns} sort={null} onChange={vi.fn()} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("starts a sort upwards", () => {
    const onChange = vi.fn();
    render(<BoardSortControl columns={columns} sort={null} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "Owner" } });

    expect(onChange).toHaveBeenCalledWith({ key: "Owner", direction: "asc" });
  });

  it("keeps the direction when another property is chosen", () => {
    const onChange = vi.fn();
    render(
      <BoardSortControl
        columns={columns}
        sort={{ column: columns[0], direction: "desc" }}
        onChange={onChange}
      />,
    );

    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "Owner" } });

    expect(onChange).toHaveBeenCalledWith({ key: "Owner", direction: "desc" });
  });

  it("goes back to page order", () => {
    const onChange = vi.fn();
    render(
      <BoardSortControl
        columns={columns}
        sort={{ column: columns[0], direction: "asc" }}
        onChange={onChange}
      />,
    );

    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "" } });

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("names the direction in use, and switches it", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <BoardSortControl
        columns={columns}
        sort={{ column: columns[0], direction: "asc" }}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ascending" }));
    expect(onChange).toHaveBeenLastCalledWith({ key: "Due", direction: "desc" });

    rerender(
      <BoardSortControl
        columns={columns}
        sort={{ column: columns[0], direction: "desc" }}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Descending" }));
    expect(onChange).toHaveBeenLastCalledWith({ key: "Due", direction: "asc" });
  });
});
