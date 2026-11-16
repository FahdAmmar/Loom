import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { StaleTabBanner } from "./StaleTabBanner";
import { tabSync } from "@/api/tabSync";
import { useEditorStore } from "@/stores/useEditorStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";

const reload = vi.fn();

beforeEach(() => {
  reload.mockClear();
  // jsdom's `location.reload` cannot be replaced in place, so the whole object is.
  vi.stubGlobal("location", { ...window.location, reload });
  tabSync.start(1);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useSettingsStore.getState().setDirection("ltr");
});

describe("StaleTabBanner", () => {
  it("renders nothing while this tab is up to date", () => {
    const { container } = render(<StaleTabBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it("appears as an alert when another tab has saved", () => {
    render(<StaleTabBanner />);

    act(() => tabSync.markStale());

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(
      "Loom was changed in another tab. Reload to see the latest data.",
    );
    expect(alert).toHaveTextContent("not saved");
  });

  it("is in Arabic when the interface is", () => {
    useSettingsStore.getState().setDirection("rtl");
    render(<StaleTabBanner />);

    act(() => tabSync.markStale());

    expect(screen.getByRole("alert")).toHaveTextContent("تم تغيير Loom في تبويب آخر");
    expect(screen.getByRole("button", { name: "إعادة التحميل" })).toBeInTheDocument();
  });

  it("reloads on request, after handing over pending edits, and not by itself", () => {
    const clear = vi.spyOn(useEditorStore.getState(), "clear");
    render(<StaleTabBanner />);
    act(() => tabSync.markStale());
    expect(reload).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reload" }));

    expect(clear).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(clear.mock.invocationCallOrder[0]).toBeLessThan(reload.mock.invocationCallOrder[0]);
  });

  it("keeps this tab's version on request and then goes away", async () => {
    const keep = vi.fn(async () => tabSync.resume(2));
    tabSync.setKeepHandler(keep);
    render(<StaleTabBanner />);
    act(() => tabSync.markStale());

    fireEvent.click(screen.getByRole("button", { name: "Keep this tab's version" }));

    await vi.waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(keep).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it("stays, and can be tried again, when keeping did not work", async () => {
    tabSync.setKeepHandler(vi.fn(async () => {})); // another tab kept committing: still stale
    render(<StaleTabBanner />);
    act(() => tabSync.markStale());

    const button = screen.getByRole("button", { name: "Keep this tab's version" });
    fireEvent.click(button);

    await vi.waitFor(() => expect(button).toBeEnabled());
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("offers two real buttons that can take focus, and has no accessibility violations", async () => {
    const { container } = render(<StaleTabBanner />);
    act(() => tabSync.markStale());

    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.tagName)).toEqual(["BUTTON", "BUTTON"]);
    for (const button of buttons) {
      button.focus();
      expect(button).toHaveFocus();
    }
    await expectNoA11yViolations(container);
  });
});
