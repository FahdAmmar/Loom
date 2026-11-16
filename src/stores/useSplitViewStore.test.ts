import { beforeEach, describe, expect, it } from "vitest";

import { useSplitViewStore } from "@/stores/useSplitViewStore";

beforeEach(() => {
  localStorage.clear();
  useSplitViewStore.setState({ pageId: null });
});

describe("useSplitViewStore", () => {
  it("opens a page in the second pane and closes it again", () => {
    useSplitViewStore.getState().open("page-1");
    expect(useSplitViewStore.getState().pageId).toBe("page-1");
    useSplitViewStore.getState().close();
    expect(useSplitViewStore.getState().pageId).toBeNull();
  });

  it("remembers the page on this device", async () => {
    useSplitViewStore.getState().open("page-1");
    const saved = localStorage.getItem("loom-split-view");
    useSplitViewStore.setState({ pageId: null });
    localStorage.setItem("loom-split-view", saved ?? "");
    await useSplitViewStore.persist.rehydrate();
    expect(useSplitViewStore.getState().pageId).toBe("page-1");
  });

  it("ignores a stored value that is not a page id", async () => {
    localStorage.setItem(
      "loom-split-view",
      JSON.stringify({ state: { pageId: 42 }, version: 0 }),
    );
    await useSplitViewStore.persist.rehydrate();
    expect(useSplitViewStore.getState().pageId).toBeNull();
    localStorage.setItem(
      "loom-split-view",
      JSON.stringify({ state: { pageId: "" }, version: 0 }),
    );
    await useSplitViewStore.persist.rehydrate();
    expect(useSplitViewStore.getState().pageId).toBeNull();
  });
});
