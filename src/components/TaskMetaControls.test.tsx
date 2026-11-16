import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TaskMetaControls } from "@/components/TaskMetaControls";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";

const TODAY = "2026-10-21";

type Props = Parameters<typeof TaskMetaControls>[0];

function renderControls(overrides: Partial<Props> = {}) {
  const onChange = vi.fn();
  const view = render(
    <TaskMetaControls
      due={null}
      priority={null}
      checked={false}
      todayKey={TODAY}
      onChange={onChange}
      {...overrides}
    />,
  );
  return { onChange, ...view };
}

function dateInput(): HTMLInputElement {
  return screen.getByLabelText("Due date") as HTMLInputElement;
}

afterEach(() => {
  cleanup();
  useSettingsStore.getState().setDirection("ltr");
});

describe("TaskMetaControls — due date", () => {
  it("shows the stored due date", () => {
    renderControls({ due: "2026-10-30" });
    expect(dateInput().value).toBe("2026-10-30");
  });

  it("saves a picked date when the field loses focus, not on every change", () => {
    const { onChange } = renderControls();
    fireEvent.change(dateInput(), { target: { value: "2026-11-02" } });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.blur(dateInput());
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ due: "2026-11-02" });
  });

  it("saves on Enter for keyboard users", () => {
    const { onChange } = renderControls();
    fireEvent.change(dateInput(), { target: { value: "2026-11-02" } });
    fireEvent.keyDown(dateInput(), { key: "Enter" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ due: "2026-11-02" });
  });

  it("does nothing when the date did not change", () => {
    const { onChange } = renderControls({ due: "2026-10-30" });
    fireEvent.blur(dateInput());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("clears the date when the field is emptied", () => {
    const { onChange } = renderControls({ due: "2026-10-30" });
    fireEvent.change(dateInput(), { target: { value: "" } });
    fireEvent.blur(dateInput());
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ due: null });
  });

  it("offers a clear button only while a date is set", () => {
    const { onChange, rerender } = renderControls({ due: "2026-10-30" });
    fireEvent.click(screen.getByRole("button", { name: "Clear due date" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ due: null });

    rerender(
      <TaskMetaControls
        due={null}
        priority={null}
        checked={false}
        todayKey={TODAY}
        onChange={onChange}
      />,
    );
    expect(screen.queryByRole("button", { name: "Clear due date" })).not.toBeInTheDocument();
  });

  it("follows a date that changed elsewhere", () => {
    const { rerender, onChange } = renderControls({ due: "2026-10-30" });
    rerender(
      <TaskMetaControls
        due={null}
        priority={null}
        checked={false}
        todayKey={TODAY}
        onChange={onChange}
      />,
    );
    expect(dateInput().value).toBe("");
  });
});

describe("TaskMetaControls — status badge (text, not colour alone)", () => {
  it("flags an open task that is past due", () => {
    renderControls({ due: "2026-10-20" });
    expect(screen.getByText("Overdue")).toBeInTheDocument();
  });

  it("flags an open task due today", () => {
    renderControls({ due: TODAY });
    expect(screen.getByText("Today")).toBeInTheDocument();
  });

  it("shows no badge for a future date, no date, or a finished task", () => {
    const { rerender, onChange } = renderControls({ due: "2026-10-22" });
    expect(screen.queryByText("Overdue")).not.toBeInTheDocument();
    expect(screen.queryByText("Today")).not.toBeInTheDocument();

    rerender(
      <TaskMetaControls
        due="2026-10-01"
        priority={null}
        checked
        todayKey={TODAY}
        onChange={onChange}
      />,
    );
    expect(screen.queryByText("Overdue")).not.toBeInTheDocument();
  });
});

describe("TaskMetaControls — priority", () => {
  function openMenu() {
    fireEvent.keyDown(screen.getByRole("button", { name: /^Priority:/ }), { key: "Enter" });
    return screen.getByRole("menu");
  }

  it("names the current priority in words", () => {
    renderControls({ priority: 1 });
    const trigger = screen.getByRole("button", { name: "Priority: High" });
    expect(trigger).toHaveTextContent("High");
  });

  it("says there is no priority when none is set", () => {
    renderControls();
    expect(screen.getByRole("button", { name: "Priority: No priority" })).toBeInTheDocument();
  });

  it("lists the levels and marks the current one", () => {
    renderControls({ priority: 2 });
    const items = within(openMenu()).getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent)).toEqual([
      "High",
      "Medium",
      "Low",
      "No priority",
    ]);
    expect(items[1]).toHaveAttribute("aria-checked", "true");
  });

  it("sets a priority", () => {
    const { onChange } = renderControls();
    fireEvent.click(within(openMenu()).getByRole("menuitemradio", { name: "Low" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ priority: 3 });
  });

  it("clears the priority", () => {
    const { onChange } = renderControls({ priority: 1 });
    fireEvent.click(within(openMenu()).getByRole("menuitemradio", { name: "No priority" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ priority: null });
  });
});

describe("TaskMetaControls — presentation", () => {
  it("stays hidden until hover or focus while empty and quiet", () => {
    const { container } = renderControls({ quiet: true });
    expect(container.firstElementChild).toHaveClass("opacity-0");
  });

  it("is always visible once a value is set, or when not quiet", () => {
    const { container, unmount } = renderControls({ quiet: true, priority: 2 });
    expect(container.firstElementChild).not.toHaveClass("opacity-0");
    unmount();

    const second = renderControls({ quiet: false });
    expect(second.container.firstElementChild).not.toHaveClass("opacity-0");
  });

  it("is in Arabic when the interface is", () => {
    useSettingsStore.getState().setDirection("rtl");
    renderControls({ due: "2026-10-20", priority: 1 });
    expect(screen.getByLabelText("تاريخ الاستحقاق")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "مسح تاريخ الاستحقاق" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "الأولوية: عالية" })).toBeInTheDocument();
    expect(screen.getByText("متأخرة")).toBeInTheDocument();
  });

  it("has no accessibility violations", async () => {
    const { container } = renderControls({ due: "2026-10-20", priority: 2 });
    await expectNoA11yViolations(container);
  });
});
