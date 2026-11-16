import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TabBar } from "@/layouts/TabBar";
import { usePageStore } from "@/stores/usePageStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { useTabsStore } from "@/stores/useTabsStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makePage } from "@/test/fixtures";

const pages = {
  a: makePage({ id: "a", title: "Alpha", icon: "🚀" }),
  b: makePage({ id: "b", title: "Beta" }),
  c: makePage({ id: "c", title: "" }),
};

function seedTabs(activeTabId: string | null = "t1") {
  usePageStore.setState({ pagesById: pages, hasLoaded: true });
  useTabsStore.setState({
    tabs: [
      { id: "t1", path: "/w/default/p/a" },
      { id: "t2", path: "/w/default/p/b" },
      { id: "t3", path: "/w/default/p/c" },
      { id: "t4", path: "/w/default/graph" },
    ],
    activeTabId,
  });
}

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

function renderBar() {
  return render(
    <MemoryRouter initialEntries={["/w/default/p/a"]}>
      <TabBar />
      <Where />
    </MemoryRouter>,
  );
}

const tabs = () => screen.getAllByRole("tab");

beforeEach(() => {
  localStorage.clear();
  seedTabs();
});

afterEach(() => {
  cleanup();
  useSettingsStore.getState().setDirection("ltr");
  useTabsStore.setState({ tabs: [], activeTabId: null });
});

describe("TabBar", () => {
  it("is not drawn until a second tab is open", () => {
    useTabsStore.setState({ tabs: [{ id: "t1", path: "/w/default/p/a" }], activeTabId: "t1" });
    renderBar();

    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("is a named tab list with one selected tab per open route", () => {
    renderBar();

    expect(screen.getByRole("navigation", { name: "Tabs" })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Open tabs" })).toBeInTheDocument();
    expect(tabs().map((tab) => tab.textContent)).toEqual([
      "🚀Alpha",
      "Beta",
      "Untitled",
      "Graph",
    ]);
    expect(tabs().map((tab) => tab.getAttribute("aria-selected"))).toEqual([
      "true",
      "false",
      "false",
      "false",
    ]);
  });

  it("makes only the selected tab a tab stop", () => {
    renderBar();

    expect(tabs().map((tab) => tab.tabIndex)).toEqual([0, -1, -1, -1]);
  });

  it("falls back to the first tab as the tab stop when no tab is selected", () => {
    seedTabs(null);
    renderBar();

    expect(tabs().map((tab) => tab.tabIndex)).toEqual([0, -1, -1, -1]);
  });

  it("follows a rename at once", () => {
    renderBar();

    act(() => {
      usePageStore.setState({ pagesById: { ...pages, b: { ...pages.b, title: "Renamed" } } });
    });

    expect(screen.getByRole("tab", { name: "Renamed" })).toBeInTheDocument();
  });

  it("shows a tab by navigating to its route", () => {
    renderBar();

    fireEvent.click(screen.getByRole("tab", { name: "Beta" }));

    expect(screen.getByTestId("where")).toHaveTextContent("/w/default/p/b");
  });

  it("moves focus with the arrow keys, Home and End, wrapping at the ends", () => {
    renderBar();
    tabs()[0]?.focus();

    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowRight" });
    expect(tabs()[1]).toHaveFocus();

    fireEvent.keyDown(document.activeElement as Element, { key: "End" });
    expect(tabs()[3]).toHaveFocus();

    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowRight" });
    expect(tabs()[0]).toHaveFocus();

    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowLeft" });
    expect(tabs()[3]).toHaveFocus();

    fireEvent.keyDown(document.activeElement as Element, { key: "Home" });
    expect(tabs()[0]).toHaveFocus();
  });

  it("mirrors the arrow keys in a right-to-left interface", () => {
    useSettingsStore.getState().setDirection("rtl");
    renderBar();
    tabs()[0]?.focus();

    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowLeft" });

    expect(tabs()[1]).toHaveFocus();
  });

  it("does not show a tab only because focus reached it", () => {
    renderBar();
    tabs()[0]?.focus();

    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowRight" });

    expect(screen.getByTestId("where")).toHaveTextContent("/w/default/p/a");
  });

  it("closes the focused tab with Delete", () => {
    renderBar();
    tabs()[1]?.focus();

    fireEvent.keyDown(document.activeElement as Element, { key: "Delete" });

    expect(useTabsStore.getState().tabs.map((tab) => tab.id)).toEqual(["t1", "t3", "t4"]);
    expect(screen.getByTestId("where")).toHaveTextContent("/w/default/p/a");
  });

  it("goes to the neighbouring tab when the tab on screen is closed", () => {
    renderBar();
    tabs()[0]?.focus();

    fireEvent.keyDown(document.activeElement as Element, { key: "Delete" });

    expect(screen.getByTestId("where")).toHaveTextContent("/w/default/p/b");
  });

  it("closes a tab with its close mark, or a middle click", () => {
    renderBar();

    fireEvent.click(tabs()[1]!.lastElementChild!);
    expect(screen.queryByRole("tab", { name: "Beta" })).not.toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/w/default/p/a");

    fireEvent(
      screen.getByRole("tab", { name: "Graph" }),
      new MouseEvent("auxclick", { button: 1, bubbles: true, cancelable: true }),
    );
    expect(screen.queryByRole("tab", { name: "Graph" })).not.toBeInTheDocument();
  });

  it("keeps the close mark out of the accessibility tree and names it for the pointer", () => {
    renderBar();

    const mark = tabs()[1]!.lastElementChild!;
    expect(mark).toHaveAttribute("aria-hidden", "true");
    expect(mark).toHaveAttribute("title", "Close Beta");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows a tab with Enter or Space", () => {
    renderBar();
    tabs()[1]?.focus();

    fireEvent.keyDown(document.activeElement as Element, { key: "Enter" });
    expect(screen.getByTestId("where")).toHaveTextContent("/w/default/p/b");

    tabs()[2]?.focus();
    fireEvent.keyDown(document.activeElement as Element, { key: " " });
    expect(screen.getByTestId("where")).toHaveTextContent("/w/default/p/c");
  });

  it("moves the focused tab with Alt+Shift+arrow and says where it went", () => {
    renderBar();
    tabs()[0]?.focus();

    fireEvent.keyDown(document.activeElement as Element, {
      key: "ArrowRight",
      altKey: true,
      shiftKey: true,
    });

    expect(useTabsStore.getState().tabs.map((tab) => tab.id)).toEqual(["t2", "t1", "t3", "t4"]);
    expect(screen.getByText("Alpha is now tab 2 of 4.")).toBeInTheDocument();
  });

  it("leaves the order alone when a tab is already at the end", () => {
    renderBar();
    tabs()[0]?.focus();

    fireEvent.keyDown(document.activeElement as Element, {
      key: "ArrowLeft",
      altKey: true,
      shiftKey: true,
    });

    expect(useTabsStore.getState().tabs.map((tab) => tab.id)).toEqual(["t1", "t2", "t3", "t4"]);
  });

  it("names its tabs and buttons in Arabic", () => {
    useSettingsStore.getState().setDirection("rtl");
    renderBar();

    expect(
      screen.getByRole("tablist", { name: "علامات التبويب المفتوحة" }),
    ).toBeInTheDocument();
    expect(tabs()[1]!.lastElementChild).toHaveAttribute("title", "إغلاق Beta");
  });

  it("has no accessibility violations", async () => {
    const { container } = renderBar();

    await expectNoA11yViolations(container);
  });
});
