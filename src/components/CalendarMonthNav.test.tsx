import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CalendarMonthNav } from "@/components/CalendarMonthNav";
import { useSettingsStore } from "@/stores/useSettingsStore";

afterEach(() => {
  cleanup();
  useSettingsStore.getState().setDirection("ltr");
});

describe("CalendarMonthNav", () => {
  it("shows the month, as a live region so a change is announced", () => {
    render(<CalendarMonthNav title="October 2026" onPrevious={vi.fn()} onNext={vi.fn()} />);

    expect(screen.getByText("October 2026")).toHaveAttribute("aria-live", "polite");
  });

  it("asks for the previous and the next month", () => {
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    render(<CalendarMonthNav title="October 2026" onPrevious={onPrevious} onNext={onNext} />);

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrevious).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(onPrevious).toHaveBeenCalledTimes(1);
  });

  it("names its buttons in Arabic", () => {
    useSettingsStore.getState().setDirection("rtl");
    render(<CalendarMonthNav title="أكتوبر 2026" onPrevious={vi.fn()} onNext={vi.fn()} />);

    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Next month" })).not.toBeInTheDocument();
  });

  it("takes extra classes, so a calendar can give it a width", () => {
    const { container } = render(
      <CalendarMonthNav title="x" onPrevious={vi.fn()} onNext={vi.fn()} className="w-64" />,
    );

    expect(container.firstElementChild).toHaveClass("w-64");
  });
});
