import { beforeEach, describe, expect, it } from "vitest";

import { useTabsStore } from "@/stores/useTabsStore";

const HOME = "/w/default";
const page = (id: string) => `/w/default/p/${id}`;
const live =
  (...ids: string[]) =>
  (id: string) =>
    ids.includes(id);

function reconcile(
  pathname: string,
  isLivePage: ((id: string) => boolean) | null = live("a", "b"),
) {
  return useTabsStore.getState().reconcile({ pathname, isLivePage, homePath: HOME });
}

beforeEach(() => {
  localStorage.clear();
  useTabsStore.setState({ tabs: [], activeTabId: null });
});

describe("opening and showing tabs", () => {
  it("the first route on screen becomes the first tab", () => {
    reconcile(page("a"));
    const { tabs, activeTabId } = useTabsStore.getState();
    expect(tabs.map((tab) => tab.path)).toEqual([page("a")]);
    expect(activeTabId).toBe(tabs[0]?.id);
  });

  it("openTab adds a tab without making it the active one", () => {
    reconcile(page("a"));
    useTabsStore.getState().openTab(page("b"));
    const { tabs, activeTabId } = useTabsStore.getState();
    expect(tabs.map((tab) => tab.path)).toEqual([page("a"), page("b")]);
    expect(activeTabId).toBe(tabs[0]?.id);
  });

  it("opening a route twice keeps one tab", () => {
    useTabsStore.getState().openTab(page("a"));
    useTabsStore.getState().openTab(page("a"));
    expect(useTabsStore.getState().tabs).toHaveLength(1);
  });

  it("showing a route that has a tab activates that tab", () => {
    reconcile(page("a"));
    useTabsStore.getState().openTab(page("b"));
    reconcile(page("b"));
    const { tabs, activeTabId } = useTabsStore.getState();
    expect(activeTabId).toBe(tabs[1]?.id);
  });

  it("does not replace the store state when nothing changed", () => {
    reconcile(page("a"));
    const before = useTabsStore.getState();
    reconcile(page("a"));
    expect(useTabsStore.getState()).toBe(before);
  });
});

describe("closing tabs", () => {
  it("closing the active tab reports its neighbour and leaves none active", () => {
    reconcile(page("a"));
    useTabsStore.getState().openTab(page("b"));
    const [first] = useTabsStore.getState().tabs;
    const result = useTabsStore.getState().closeTab(first!.id);
    expect(result.wasActive).toBe(true);
    expect(result.neighborPath).toBe(page("b"));
    expect(useTabsStore.getState().activeTabId).toBeNull();
  });

  it("closing another tab keeps the active one", () => {
    reconcile(page("a"));
    useTabsStore.getState().openTab(page("b"));
    const [first, second] = useTabsStore.getState().tabs;
    useTabsStore.getState().closeTab(second!.id);
    expect(useTabsStore.getState().tabs).toEqual([first]);
    expect(useTabsStore.getState().activeTabId).toBe(first!.id);
  });
});

describe("reordering", () => {
  it("moves a tab", () => {
    useTabsStore.getState().openTab(page("a"));
    useTabsStore.getState().openTab(page("b"));
    useTabsStore.getState().reorderTab(0, 1);
    expect(useTabsStore.getState().tabs.map((tab) => tab.path)).toEqual([page("b"), page("a")]);
  });
});

describe("a deleted page", () => {
  it("closes its tab and sends the reader to the neighbour", () => {
    reconcile(page("a"));
    useTabsStore.getState().openTab(page("b"));
    const redirect = reconcile(page("a"), live("b"));
    expect(redirect).toBe(page("b"));
    expect(useTabsStore.getState().tabs.map((tab) => tab.path)).toEqual([page("b")]);
  });

  it("closes the tab of a page that is open in the background", () => {
    reconcile(page("a"));
    useTabsStore.getState().openTab(page("b"));
    const redirect = reconcile(page("a"), live("a"));
    expect(redirect).toBeNull();
    expect(useTabsStore.getState().tabs.map((tab) => tab.path)).toEqual([page("a")]);
  });

  it("closes nothing before the pages have loaded", () => {
    reconcile(page("a"));
    useTabsStore.getState().openTab(page("b"));
    reconcile(page("a"), null);
    expect(useTabsStore.getState().tabs).toHaveLength(2);
  });
});

describe("persistence", () => {
  it("stores only the tabs, under loom-tabs", () => {
    reconcile(page("a"));
    const stored = JSON.parse(localStorage.getItem("loom-tabs") ?? "{}");
    expect(stored.state.tabs).toHaveLength(1);
    expect(stored.state).not.toHaveProperty("activeTabId");
  });

  it("restores tabs after a reload with none active yet", async () => {
    reconcile(page("a"));
    useTabsStore.getState().openTab(page("b"));
    const saved = localStorage.getItem("loom-tabs");
    useTabsStore.setState({ tabs: [], activeTabId: null });
    localStorage.setItem("loom-tabs", saved ?? "");
    await useTabsStore.persist.rehydrate();
    const { tabs, activeTabId } = useTabsStore.getState();
    expect(tabs.map((tab) => tab.path)).toEqual([page("a"), page("b")]);
    expect(activeTabId).toBeNull();
  });

  it("ignores damaged stored data instead of crashing", async () => {
    localStorage.setItem(
      "loom-tabs",
      JSON.stringify({
        state: { tabs: [{ id: 1 }, { id: "x", path: "/evil" }, { id: "ok", path: page("a") }] },
        version: 0,
      }),
    );
    await useTabsStore.persist.rehydrate();
    expect(useTabsStore.getState().tabs).toEqual([{ id: "ok", path: page("a") }]);
  });

  it("falls back to no tabs when the stored value has no tab list", async () => {
    localStorage.setItem("loom-tabs", JSON.stringify({ state: {}, version: 0 }));
    await useTabsStore.persist.rehydrate();
    expect(useTabsStore.getState().tabs).toEqual([]);
  });
});
