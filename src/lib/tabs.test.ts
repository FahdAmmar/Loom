import { describe, expect, it } from "vitest";

import {
  addTab,
  adjacentTab,
  MAX_TABS,
  moveTab,
  moveTargetIndex,
  nextFocusIndex,
  normalizeTabPath,
  opensInNewTab,
  pageIdOfPath,
  parseTabPath,
  reconcileTabs,
  removeTab,
  sanitizeTabs,
  tabIndexForDigit,
  type TabsState,
} from "./tabs";

const HOME = "/w/default";
const page = (id: string) => `/w/default/p/${id}`;

function idFactory() {
  let next = 0;
  return () => `new${++next}`;
}

function stateOf(paths: string[], activeIndex: number | null = null): TabsState {
  const tabs = paths.map((path, index) => ({ id: `t${index + 1}`, path }));
  return { tabs, activeTabId: activeIndex === null ? null : (tabs[activeIndex]?.id ?? null) };
}

describe("parseTabPath", () => {
  it("reads a page route and decodes its id", () => {
    expect(parseTabPath("/w/default/p/page-1")).toEqual({ kind: "page", pageId: "page-1" });
    expect(parseTabPath("/w/default/p/a%20b/")).toEqual({ kind: "page", pageId: "a b" });
  });

  it("reads every screen", () => {
    expect(parseTabPath("/w/default")).toEqual({ kind: "screen", screen: "home" });
    expect(parseTabPath("/w/default/graph")).toEqual({ kind: "screen", screen: "graph" });
    expect(parseTabPath("/w/default/tasks")).toEqual({ kind: "screen", screen: "tasks" });
    expect(parseTabPath("/w/default/tags")).toEqual({ kind: "screen", screen: "tags" });
    expect(parseTabPath("/w/default/tags/tag-1")).toEqual({ kind: "screen", screen: "tags" });
    expect(parseTabPath("/w/default/templates")).toEqual({
      kind: "screen",
      screen: "templates",
    });
    expect(parseTabPath("/w/default/trash")).toEqual({ kind: "screen", screen: "trash" });
    expect(parseTabPath("/settings")).toEqual({ kind: "screen", screen: "settings" });
    expect(parseTabPath("/settings/appearance")).toEqual({
      kind: "screen",
      screen: "settings",
    });
  });

  it("refuses anything that cannot be a tab", () => {
    expect(parseTabPath("/")).toBeNull();
    expect(parseTabPath("/nope")).toBeNull();
    expect(parseTabPath("/w")).toBeNull();
    expect(parseTabPath("/w/default/p")).toBeNull();
    expect(parseTabPath("/w/default/p/a/b")).toBeNull();
    expect(parseTabPath("/w/default/graph/extra")).toBeNull();
    expect(parseTabPath("/w/default/unknown")).toBeNull();
    expect(parseTabPath("/settings/a/b")).toBeNull();
  });

  it("ignores a query string and a hash, and a trailing slash", () => {
    expect(normalizeTabPath("/w/default/p/x/?a=1#b")).toBe("/w/default/p/x");
    expect(pageIdOfPath("/w/default/p/x#heading")).toBe("x");
    expect(pageIdOfPath("/w/default/graph")).toBeNull();
  });
});

describe("addTab", () => {
  it("appends a new tab without activating it", () => {
    const state = addTab(stateOf([HOME], 0), page("a"), idFactory());
    expect(state.tabs.map((tab) => tab.path)).toEqual([HOME, page("a")]);
    expect(state.activeTabId).toBe("t1");
  });

  it("does not duplicate a route that already has a tab", () => {
    const before = stateOf([HOME, page("a")], 0);
    expect(addTab(before, page("a"), idFactory())).toBe(before);
    expect(addTab(before, `${page("a")}/`, idFactory())).toBe(before);
  });

  it("ignores a path that cannot be a tab", () => {
    const before = stateOf([HOME], 0);
    expect(addTab(before, "/nope", idFactory())).toBe(before);
  });

  it("drops the oldest inactive tab past the cap and never the active one", () => {
    let state = stateOf([page("0")], 0);
    const createId = idFactory();
    for (let i = 1; i <= MAX_TABS; i++) state = addTab(state, page(String(i)), createId);
    expect(state.tabs).toHaveLength(MAX_TABS);
    expect(state.tabs[0]?.path).toBe(page("0"));
    expect(state.tabs.some((tab) => tab.path === page("1"))).toBe(false);
    expect(state.tabs.at(-1)?.path).toBe(page(String(MAX_TABS)));
  });
});

describe("removeTab", () => {
  it("closes an inactive tab and keeps the active one", () => {
    const result = removeTab(stateOf([HOME, page("a"), page("b")], 0), "t2");
    expect(result.state.tabs.map((tab) => tab.id)).toEqual(["t1", "t3"]);
    expect(result.state.activeTabId).toBe("t1");
    expect(result.wasActive).toBe(false);
    expect(result.neighborPath).toBeNull();
  });

  it("closing the active tab points at the tab that takes its place", () => {
    const result = removeTab(stateOf([HOME, page("a"), page("b")], 1), "t2");
    expect(result.wasActive).toBe(true);
    expect(result.neighborPath).toBe(page("b"));
    expect(result.state.activeTabId).toBeNull();
  });

  it("falls back to the previous tab when the last one is closed", () => {
    const result = removeTab(stateOf([HOME, page("a")], 1), "t2");
    expect(result.neighborPath).toBe(HOME);
  });

  it("has no neighbour when the only tab is closed", () => {
    const result = removeTab(stateOf([HOME], 0), "t1");
    expect(result.wasActive).toBe(true);
    expect(result.neighborPath).toBeNull();
    expect(result.state.tabs).toEqual([]);
  });

  it("leaves the state alone for an unknown id", () => {
    const before = stateOf([HOME], 0);
    expect(removeTab(before, "missing").state).toBe(before);
  });
});

describe("moveTab", () => {
  it("reorders and keeps the active tab", () => {
    const state = moveTab(stateOf([HOME, page("a"), page("b")], 2), 2, 0);
    expect(state.tabs.map((tab) => tab.id)).toEqual(["t3", "t1", "t2"]);
    expect(state.activeTabId).toBe("t3");
  });

  it("ignores moves that go nowhere or outside the list", () => {
    const before = stateOf([HOME, page("a")], 0);
    expect(moveTab(before, 0, 0)).toBe(before);
    expect(moveTab(before, 0, 5)).toBe(before);
    expect(moveTab(before, -1, 1)).toBe(before);
  });
});

describe("reconcileTabs", () => {
  const live =
    (...ids: string[]) =>
    (id: string) =>
      ids.includes(id);

  function run(state: TabsState, pathname: string, isLivePage = live("a", "b", "c")) {
    return reconcileTabs(state, {
      pathname,
      isLivePage,
      homePath: HOME,
      createId: idFactory(),
    });
  }

  it("opens the first tab on a fresh start", () => {
    const { state } = run({ tabs: [], activeTabId: null }, page("a"));
    expect(state.tabs).toEqual([{ id: "new1", path: page("a") }]);
    expect(state.activeTabId).toBe("new1");
  });

  it("activates the tab that already holds the route", () => {
    const { state } = run(stateOf([page("a"), page("b")], 0), page("b"));
    expect(state.activeTabId).toBe("t2");
    expect(state.tabs).toHaveLength(2);
  });

  it("keeps the same object when nothing changes", () => {
    const before = stateOf([page("a"), page("b")], 1);
    expect(run(before, page("b")).state).toBe(before);
  });

  it("navigating inside a tab replaces its route", () => {
    const { state } = run(stateOf([page("a"), page("b")], 0), page("c"));
    expect(state.tabs.map((tab) => tab.path)).toEqual([page("c"), page("b")]);
    expect(state.activeTabId).toBe("t1");
  });

  it("makes a new tab when no tab is active", () => {
    const { state } = run(stateOf([page("a")], null), page("c"));
    expect(state.tabs.map((tab) => tab.path)).toEqual([page("a"), page("c")]);
    expect(state.activeTabId).toBe("new1");
  });

  it("matches a route written with a trailing slash", () => {
    const { state } = run(stateOf([page("a"), page("b")], 1), `${page("a")}/`);
    expect(state.activeTabId).toBe("t1");
  });

  it("closes a tab whose page is gone and keeps the screen on show", () => {
    const { state, redirectTo } = run(
      stateOf([page("a"), page("gone"), page("b")], 0),
      page("a"),
    );
    expect(state.tabs.map((tab) => tab.path)).toEqual([page("a"), page("b")]);
    expect(state.activeTabId).toBe("t1");
    expect(redirectTo).toBeNull();
  });

  it("sends the reader to the neighbour when the page on screen disappears", () => {
    const { state, redirectTo } = run(
      stateOf([page("a"), page("gone"), page("b")], 1),
      page("gone"),
    );
    expect(state.tabs.map((tab) => tab.path)).toEqual([page("a"), page("b")]);
    expect(state.activeTabId).toBeNull();
    expect(redirectTo).toBe(page("b"));
  });

  it("falls back to the tab before when the vanished page was the last tab", () => {
    const { redirectTo } = run(stateOf([page("a"), page("gone")], 1), page("gone"));
    expect(redirectTo).toBe(page("a"));
  });

  it("goes home when the last tab's page disappears", () => {
    const { state, redirectTo } = run(stateOf([page("gone")], 0), page("gone"));
    expect(state.tabs).toEqual([]);
    expect(redirectTo).toBe(HOME);
  });

  it("does not redirect from a route that was never a tab", () => {
    const { state, redirectTo } = run(stateOf([page("a")], 0), page("never-opened"));
    expect(redirectTo).toBeNull();
    expect(state.activeTabId).toBeNull();
    expect(state.tabs).toHaveLength(1);
  });

  it("makes a new tab for the route the reader landed on after deleting the active page", () => {
    // The page menu navigates home in the same moment the page disappears.
    const { state, redirectTo } = run(stateOf([page("a"), page("gone")], 1), HOME);
    expect(redirectTo).toBeNull();
    expect(state.tabs.map((tab) => tab.path)).toEqual([page("a"), HOME]);
    expect(state.activeTabId).toBe("new1");
  });

  it("closes nothing while the pages are still loading", () => {
    const before = stateOf([page("a"), page("gone")], 0);
    const loading = reconcileTabs(before, {
      pathname: page("a"),
      isLivePage: null,
      homePath: HOME,
      createId: idFactory(),
    });
    expect(loading.state).toBe(before);
  });

  it("waits for the page list before turning a page route into a tab", () => {
    const before = stateOf([], null);
    const result = reconcileTabs(before, {
      pathname: page("maybe-missing"),
      isLivePage: null,
      homePath: HOME,
      createId: idFactory(),
    });
    expect(result.state).toBe(before);
  });

  it("does not wait for the page list for a screen", () => {
    const result = reconcileTabs(stateOf([], null), {
      pathname: "/w/default/graph",
      isLivePage: null,
      homePath: HOME,
      createId: idFactory(),
    });
    expect(result.state.tabs.map((tab) => tab.path)).toEqual(["/w/default/graph"]);
  });

  it("leaves no tab active on a route that cannot be a tab", () => {
    const { state } = run(stateOf([page("a")], 0), "/nope");
    expect(state.activeTabId).toBeNull();
    expect(state.tabs).toHaveLength(1);
  });

  it("treats a screen like a page", () => {
    const { state } = run(stateOf([page("a")], 0), "/w/default/graph");
    expect(state.tabs.map((tab) => tab.path)).toEqual(["/w/default/graph"]);
  });
});

describe("sanitizeTabs", () => {
  it("keeps good tabs and normalises their paths", () => {
    expect(sanitizeTabs([{ id: "x", path: "/w/default/p/a/" }])).toEqual([
      { id: "x", path: "/w/default/p/a" },
    ]);
  });

  it("drops malformed, unknown, duplicate and oversized entries", () => {
    const value = [
      null,
      "text",
      { id: 1, path: "/w/default" },
      { id: "", path: "/w/default" },
      { id: "a", path: "/elsewhere" },
      { id: "b", path: "/w/default" },
      { id: "b", path: "/w/default/graph" },
      { id: "c", path: "/w/default" },
    ];
    expect(sanitizeTabs(value)).toEqual([{ id: "b", path: "/w/default" }]);
    expect(sanitizeTabs("nope")).toEqual([]);
    const many = Array.from({ length: MAX_TABS + 5 }, (_, i) => ({
      id: `id${i}`,
      path: page(`p${i}`),
    }));
    expect(sanitizeTabs(many)).toHaveLength(MAX_TABS);
  });
});

describe("adjacentTab", () => {
  const state = stateOf([HOME, page("a"), page("b")], 2);

  it("wraps around in both directions", () => {
    expect(adjacentTab(state, 1)?.id).toBe("t1");
    expect(adjacentTab(state, -1)?.id).toBe("t2");
  });

  it("starts from an end when no tab is active", () => {
    expect(adjacentTab({ ...state, activeTabId: null }, 1)?.id).toBe("t1");
    expect(adjacentTab({ ...state, activeTabId: null }, -1)?.id).toBe("t3");
  });

  it("has nowhere to go with fewer than two tabs", () => {
    expect(adjacentTab(stateOf([HOME], 0), 1)).toBeNull();
    expect(adjacentTab(stateOf([], null), -1)).toBeNull();
  });
});

describe("tabIndexForDigit", () => {
  it("maps Alt+1 to Alt+8 to that tab", () => {
    expect(tabIndexForDigit("Digit1", 3)).toBe(0);
    expect(tabIndexForDigit("Numpad3", 3)).toBe(2);
  });

  it("maps Alt+9 to the last tab", () => {
    expect(tabIndexForDigit("Digit9", 3)).toBe(2);
    expect(tabIndexForDigit("Digit9", 12)).toBe(11);
  });

  it("ignores digits with no tab and keys that are not digits", () => {
    expect(tabIndexForDigit("Digit5", 3)).toBeNull();
    expect(tabIndexForDigit("Digit0", 3)).toBeNull();
    expect(tabIndexForDigit("KeyA", 3)).toBeNull();
    expect(tabIndexForDigit("Digit1", 0)).toBeNull();
  });
});

describe("nextFocusIndex", () => {
  it("follows the arrow keys and wraps", () => {
    expect(nextFocusIndex(0, 3, "ArrowRight", false)).toBe(1);
    expect(nextFocusIndex(2, 3, "ArrowRight", false)).toBe(0);
    expect(nextFocusIndex(0, 3, "ArrowLeft", false)).toBe(2);
  });

  it("is mirrored in a right-to-left interface", () => {
    expect(nextFocusIndex(0, 3, "ArrowLeft", true)).toBe(1);
    expect(nextFocusIndex(0, 3, "ArrowRight", true)).toBe(2);
  });

  it("jumps to the ends with Home and End and ignores other keys", () => {
    expect(nextFocusIndex(1, 3, "Home", false)).toBe(0);
    expect(nextFocusIndex(1, 3, "End", false)).toBe(2);
    expect(nextFocusIndex(1, 3, "a", false)).toBeNull();
    expect(nextFocusIndex(0, 0, "Home", false)).toBeNull();
  });
});

describe("moveTargetIndex", () => {
  it("moves one place along the screen", () => {
    expect(moveTargetIndex(1, 3, "ArrowRight", false)).toBe(2);
    expect(moveTargetIndex(1, 3, "ArrowLeft", false)).toBe(0);
  });

  it("is mirrored in a right-to-left interface", () => {
    expect(moveTargetIndex(1, 3, "ArrowLeft", true)).toBe(2);
    expect(moveTargetIndex(1, 3, "ArrowRight", true)).toBe(0);
  });

  it("stops at the ends instead of wrapping and ignores other keys", () => {
    expect(moveTargetIndex(2, 3, "ArrowRight", false)).toBeNull();
    expect(moveTargetIndex(0, 3, "ArrowLeft", false)).toBeNull();
    expect(moveTargetIndex(1, 3, "ArrowUp", false)).toBeNull();
  });
});

describe("opensInNewTab", () => {
  const click = { button: 0, metaKey: false, ctrlKey: false };

  it("is true for the middle button and for ⌘ or Ctrl with the main button", () => {
    expect(opensInNewTab({ ...click, button: 1 })).toBe(true);
    expect(opensInNewTab({ ...click, ctrlKey: true })).toBe(true);
    expect(opensInNewTab({ ...click, metaKey: true })).toBe(true);
  });

  it("is false for a plain click and for the right button", () => {
    expect(opensInNewTab(click)).toBe(false);
    expect(opensInNewTab({ ...click, button: 2, ctrlKey: true })).toBe(false);
  });
});
