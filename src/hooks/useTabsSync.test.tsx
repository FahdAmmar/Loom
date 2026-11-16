import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useTabsSync } from "@/hooks/useTabsSync";
import { usePageStore } from "@/stores/usePageStore";
import { useTabsStore } from "@/stores/useTabsStore";
import { makePage } from "@/test/fixtures";

const pages = {
  a: makePage({ id: "a", title: "Alpha" }),
  b: makePage({ id: "b", title: "Beta" }),
};

let go: (path: string) => void = () => {};

function Probe() {
  useTabsSync();
  const navigate = useNavigate();
  go = (path) => navigate(path);
  return <output data-testid="where">{useLocation().pathname}</output>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Probe />
    </MemoryRouter>,
  );
}

const tabPaths = () => useTabsStore.getState().tabs.map((tab) => tab.path);

beforeEach(() => {
  localStorage.clear();
  useTabsStore.setState({ tabs: [], activeTabId: null });
  usePageStore.setState({ pagesById: pages, hasLoaded: true });
});

afterEach(cleanup);

describe("useTabsSync", () => {
  it("opens a tab for the page on screen", () => {
    renderAt("/w/default/p/a");

    expect(tabPaths()).toEqual(["/w/default/p/a"]);
    expect(useTabsStore.getState().activeTabId).toBe(useTabsStore.getState().tabs[0]?.id);
  });

  it("navigating inside the active tab replaces its route", () => {
    renderAt("/w/default/p/a");

    act(() => go("/w/default/p/b"));

    expect(tabPaths()).toEqual(["/w/default/p/b"]);
  });

  it("showing a page that already has a tab selects that tab", () => {
    renderAt("/w/default/p/a");
    act(() => useTabsStore.getState().openTab("/w/default/p/b"));

    act(() => go("/w/default/p/b"));

    expect(tabPaths()).toEqual(["/w/default/p/a", "/w/default/p/b"]);
    expect(useTabsStore.getState().activeTabId).toBe(useTabsStore.getState().tabs[1]?.id);
  });

  it("closes the tab of a deleted page and shows its neighbour", () => {
    renderAt("/w/default/p/b");
    act(() => useTabsStore.getState().openTab("/w/default/p/a"));

    act(() => usePageStore.setState({ pagesById: { a: pages.a } }));

    expect(tabPaths()).toEqual(["/w/default/p/a"]);
    expect(screen.getByTestId("where")).toHaveTextContent("/w/default/p/a");
  });

  it("goes to the workspace home when the only tab's page is deleted", () => {
    renderAt("/w/default/p/b");

    act(() => usePageStore.setState({ pagesById: { a: pages.a } }));

    expect(screen.getByTestId("where")).toHaveTextContent(/^\/w\/default$/);
  });

  it("closes no tab while the page list is still loading", () => {
    usePageStore.setState({ pagesById: {}, hasLoaded: false });
    useTabsStore.setState({ tabs: [{ id: "t1", path: "/w/default/p/a" }], activeTabId: null });

    renderAt("/w/default/graph");

    expect(tabPaths()).toContain("/w/default/p/a");
  });
});
