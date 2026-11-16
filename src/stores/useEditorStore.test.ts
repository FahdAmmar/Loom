import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

import { initDb, mockDb } from "@/api/_mockDb";
import * as blocksApi from "@/api/blocks";
import * as idb from "@/api/idbStorage";
import * as linksApi from "@/api/links";
import { persistence } from "@/api/persistence";
import { tabSync } from "@/api/tabSync";
import { useEditorStore } from "@/stores/useEditorStore";

const PAGE_ID = "test-page";

function resetStore() {
  useEditorStore.setState({
    blocksById: {},
    loadedPageId: null,
    isLoading: false,
    saveStatus: "idle",
    collapsedToggleIds: {},
  });
}

beforeEach(() => {
  resetStore();
});

describe("changeBlockType", () => {
  it(
    "is not reverted by a stale debounced content save queued before the conversion " +
      "(regression: /board and every other slash command used to lose its content ~600ms " +
      "after being selected, if picked within the 600ms debounce window of the last keystroke)",
    async () => {
      vi.useFakeTimers();
      try {
        const block = await blocksApi.createBlock({
          pageId: PAGE_ID,
          type: "paragraph",
          content: { html: "" },
        });
        useEditorStore.setState({ blocksById: { [block.id]: block }, loadedPageId: PAGE_ID });

        // Simulates typing "/board" — the last keystroke arms a 600ms
        // debounced save of that (about to be stale) text.
        useEditorStore.getState().updateBlockContent(block.id, { html: "<p>/board</p>" });

        // Selecting the slash command converts the block before the debounce fires.
        await useEditorStore.getState().changeBlockType(block.id, "board", { columns: [] });

        // Advance past the original debounce window.
        await vi.advanceTimersByTimeAsync(700);

        const current = useEditorStore.getState().blocksById[block.id];
        expect(current.type).toBe("board");
        expect(current.content).toEqual({ columns: [] });
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("does nothing for a block id that isn't loaded", async () => {
    await expect(
      useEditorStore.getState().changeBlockType("missing", "table", { rows: [] }),
    ).resolves.toBeUndefined();
  });
});

describe("updateBlockContent", () => {
  it("updates local state immediately (optimistic)", async () => {
    const block = await blocksApi.createBlock({
      pageId: PAGE_ID,
      type: "paragraph",
      content: { html: "old" },
    });
    useEditorStore.setState({ blocksById: { [block.id]: block }, loadedPageId: PAGE_ID });

    useEditorStore.getState().updateBlockContent(block.id, { html: "new" });

    expect(useEditorStore.getState().blocksById[block.id].content.html).toBe("new");
  });

  it("persists after the debounce window", async () => {
    vi.useFakeTimers();
    try {
      const block = await blocksApi.createBlock({
        pageId: PAGE_ID,
        type: "paragraph",
        content: { html: "old" },
      });
      useEditorStore.setState({ blocksById: { [block.id]: block }, loadedPageId: PAGE_ID });

      useEditorStore.getState().updateBlockContent(block.id, { html: "new" });
      await vi.advanceTimersByTimeAsync(700);

      const persisted = await blocksApi.listBlocks(PAGE_ID);
      expect(persisted.find((b) => b.id === block.id)?.content.html).toBe("new");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does nothing for a block id that isn't loaded", () => {
    expect(() =>
      useEditorStore.getState().updateBlockContent("missing", { html: "x" }),
    ).not.toThrow();
  });
});

describe("text that is typed but not saved yet", () => {
  async function loadedBlock(html: string) {
    const block = await blocksApi.createBlock({
      pageId: PAGE_ID,
      type: "paragraph",
      content: { html },
    });
    useEditorStore.setState((s) => ({
      blocksById: { ...s.blocksById, [block.id]: block },
      loadedPageId: PAGE_ID,
    }));
    return block;
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    useEditorStore.getState().clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("stays in the store when an older save finishes after more typing", async () => {
    const block = await loadedBlock("old");
    let finishFirstSave: (saved: typeof block) => void = () => {};
    vi.spyOn(blocksApi, "updateBlock").mockImplementationOnce(
      () => new Promise((resolve) => (finishFirstSave = resolve)),
    );

    useEditorStore.getState().updateBlockContent(block.id, { html: "a" });
    await vi.advanceTimersByTimeAsync(700); // the first save is now on its way
    useEditorStore.getState().updateBlockContent(block.id, { html: "ab" });
    finishFirstSave({ ...block, content: { html: "a" } });
    await vi.advanceTimersByTimeAsync(0);

    expect(useEditorStore.getState().blocksById[block.id].content.html).toBe("ab");

    await vi.advanceTimersByTimeAsync(700);
    expect(useEditorStore.getState().blocksById[block.id].content.html).toBe("ab");
    const persisted = await blocksApi.listBlocks(PAGE_ID);
    expect(persisted.find((b) => b.id === block.id)?.content.html).toBe("ab");
  });

  it("stays in the store when a block is added next to it", async () => {
    const block = await loadedBlock("old");

    useEditorStore.getState().updateBlockContent(block.id, { html: "typed" });
    const added = await useEditorStore
      .getState()
      .createBlock({ pageId: PAGE_ID, type: "paragraph", content: { html: "" } });

    const { blocksById } = useEditorStore.getState();
    expect(blocksById[block.id].content.html).toBe("typed");
    expect(blocksById[added.id]).toBeDefined();
  });

  it("stays in the store when a block next to it is moved", async () => {
    const first = await loadedBlock("first");
    const second = await loadedBlock("second");

    useEditorStore.getState().updateBlockContent(first.id, { html: "typed" });
    await useEditorStore.getState().moveBlock(second.id, "up");

    const { blocksById } = useEditorStore.getState();
    expect(blocksById[first.id].content.html).toBe("typed");
    expect(blocksById[second.id].order).toBeLessThan(blocksById[first.id].order);
  });

  it("goes back to following the API once the text is saved", async () => {
    const block = await loadedBlock("old");

    useEditorStore.getState().updateBlockContent(block.id, { html: "typed" });
    await vi.advanceTimersByTimeAsync(700);
    // Something else (another editor, an undo) changes the stored text.
    await blocksApi.updateBlock(block.id, { content: { html: "from elsewhere" } });
    await useEditorStore
      .getState()
      .createBlock({ pageId: PAGE_ID, type: "paragraph", content: { html: "" } });

    expect(useEditorStore.getState().blocksById[block.id].content.html).toBe("from elsewhere");
  });
});

describe("loadBlocks", () => {
  it("ignores a stale response after the page changed again before it resolved", async () => {
    await blocksApi.createBlock({
      pageId: "page-a",
      type: "paragraph",
      content: { html: "a" },
    });
    await blocksApi.createBlock({
      pageId: "page-b",
      type: "paragraph",
      content: { html: "b" },
    });

    const firstLoad = useEditorStore.getState().loadBlocks("page-a");
    // Immediately navigate again before the first load resolves.
    await useEditorStore.getState().loadBlocks("page-b");
    await firstLoad;

    expect(useEditorStore.getState().loadedPageId).toBe("page-b");
    const loadedHtml = Object.values(useEditorStore.getState().blocksById).map(
      (b) => b.content.html,
    );
    expect(loadedHtml).toEqual(["b"]);
  });
});

describe("deleteBlock", () => {
  it("removes the block and its descendants from local state", async () => {
    const toggle = await blocksApi.createBlock({
      pageId: PAGE_ID,
      type: "toggle",
      content: { html: "Toggle" },
    });
    const child = await blocksApi.createBlock({
      pageId: PAGE_ID,
      type: "bulletList",
      content: { html: "child" },
      parentBlockId: toggle.id,
    });
    useEditorStore.setState({
      blocksById: { [toggle.id]: toggle, [child.id]: child },
      loadedPageId: PAGE_ID,
    });

    await useEditorStore.getState().deleteBlock(toggle.id);

    expect(useEditorStore.getState().blocksById).toEqual({});
  });
});

describe("save status while another tab has saved (this tab is stale)", () => {
  async function loadedBlock() {
    const block = await blocksApi.createBlock({
      pageId: PAGE_ID,
      type: "paragraph",
      content: { html: "old" },
    });
    useEditorStore.setState({ blocksById: { [block.id]: block }, loadedPageId: PAGE_ID });
    return block;
  }

  async function typeAndWait(blockId: string, html: string) {
    useEditorStore.getState().updateBlockContent(blockId, { html });
    await vi.advanceTimersByTimeAsync(700);
  }

  beforeEach(async () => {
    vi.useFakeTimers();
    // Earlier tests leave debounced saves queued, and "saved" is only reported once none are.
    useEditorStore.getState().clear();
    await vi.advanceTimersByTimeAsync(700);
    resetStore();
  });
  afterEach(() => vi.useRealTimers());

  it("reports an edit as saved when storage is up to date", async () => {
    const block = await loadedBlock();
    await typeAndWait(block.id, "new");
    expect(useEditorStore.getState().saveStatus).toBe("saved");
  });

  it("reports an error, not Saved, for an edit made after the tab went stale", async () => {
    const block = await loadedBlock();
    tabSync.markStale();

    await typeAndWait(block.id, "new");

    expect(useEditorStore.getState().saveStatus).toBe("error");
  });

  it("turns Saved into an error when the tab goes stale afterwards, and back once resumed", async () => {
    const block = await loadedBlock();
    await typeAndWait(block.id, "new");
    expect(useEditorStore.getState().saveStatus).toBe("saved");

    tabSync.markStale();
    expect(useEditorStore.getState().saveStatus).toBe("error");

    tabSync.resume(tabSync.revision());
    expect(useEditorStore.getState().saveStatus).toBe("saved");
  });

  it("shows nothing for a page that has not been edited", () => {
    tabSync.markStale();
    expect(useEditorStore.getState().saveStatus).toBe("idle");
  });
});

describe("save status while the device refuses saves", () => {
  const quotaError = () =>
    new DOMException("The quota has been exceeded.", "QuotaExceededError");

  async function loadedBlock() {
    const block = await blocksApi.createBlock({
      pageId: PAGE_ID,
      type: "paragraph",
      content: { html: "old" },
    });
    useEditorStore.setState({ blocksById: { [block.id]: block }, loadedPageId: PAGE_ID });
    return block;
  }

  async function typeAndWait(blockId: string, html: string) {
    useEditorStore.getState().updateBlockContent(blockId, { html });
    await vi.advanceTimersByTimeAsync(700);
  }

  let commit: MockInstance<typeof idb.idbCommitIfRevision>;

  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await initDb(); // before the fake timers: storage itself is the real fake-indexeddb
    // Storage is replaced by a stub, so that everything below is plain promises.
    commit = vi.spyOn(idb, "idbCommitIfRevision").mockResolvedValue({ ok: true, current: 1 });
    vi.useFakeTimers();
    useEditorStore.getState().clear();
    await vi.advanceTimersByTimeAsync(700);
    resetStore();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reports an error, not Saved, for an edit the device did not take", async () => {
    const block = await loadedBlock();
    commit.mockRejectedValue(quotaError());

    await typeAndWait(block.id, "new");

    expect(useEditorStore.getState().saveStatus).toBe("error");
  });

  it("goes back to Saved once saving works again", async () => {
    const block = await loadedBlock();
    commit.mockRejectedValue(quotaError());
    await typeAndWait(block.id, "new");
    expect(useEditorStore.getState().saveStatus).toBe("error");

    // Every save writes the whole database, so a single later success covers the edit.
    commit.mockResolvedValue({ ok: true, current: 1 });
    persistence.retrySave();
    await vi.advanceTimersByTimeAsync(0);

    expect(useEditorStore.getState().saveStatus).toBe("saved");
  });

  it("shows nothing for a page that has not been edited", async () => {
    commit.mockRejectedValue(quotaError());
    mockDb.resetToDemo();
    await vi.advanceTimersByTimeAsync(0);

    expect(persistence.saveFailed()).toBe(true);
    expect(useEditorStore.getState().saveStatus).toBe("idle");
  });
});

describe("page embeds", () => {
  const SOURCE_ID = "source-page";
  const OTHER_ID = "other-page";

  async function seedParagraph() {
    const block = await blocksApi.createBlock({
      pageId: PAGE_ID,
      type: "paragraph",
      content: { html: "" },
    });
    useEditorStore.setState({ blocksById: { [block.id]: block }, loadedPageId: PAGE_ID });
    return block;
  }

  async function linkedTargets() {
    const links = await linksApi.listAllLinks();
    return links.filter((l) => l.sourcePageId === PAGE_ID).map((l) => l.targetPageId);
  }

  it("counts an embed made from a block as a link to its page", async () => {
    const block = await seedParagraph();

    await useEditorStore
      .getState()
      .changeBlockType(block.id, "pageEmbed", { pageId: SOURCE_ID });

    expect(await linkedTargets()).toEqual([SOURCE_ID]);
  });

  it("counts an embed created with its page already chosen", async () => {
    const block = await seedParagraph();

    await useEditorStore.getState().createBlock({
      pageId: PAGE_ID,
      type: "pageEmbed",
      content: { pageId: SOURCE_ID },
      afterBlockId: block.id,
    });

    expect(await linkedTargets()).toEqual([SOURCE_ID]);
  });

  it("has no link while the embed has no page, and gains it when one is chosen", async () => {
    vi.useFakeTimers();
    try {
      const block = await seedParagraph();
      await useEditorStore.getState().changeBlockType(block.id, "pageEmbed", {});
      expect(await linkedTargets()).toEqual([]);

      useEditorStore.getState().updateBlockContent(block.id, { pageId: SOURCE_ID });
      await vi.advanceTimersByTimeAsync(700);

      expect(await linkedTargets()).toEqual([SOURCE_ID]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("moves the link when another page is chosen", async () => {
    vi.useFakeTimers();
    try {
      const block = await seedParagraph();
      await useEditorStore
        .getState()
        .changeBlockType(block.id, "pageEmbed", { pageId: SOURCE_ID });

      useEditorStore.getState().updateBlockContent(block.id, { pageId: OTHER_ID });
      await vi.advanceTimersByTimeAsync(700);

      expect(await linkedTargets()).toEqual([OTHER_ID]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops the link when the embed turns into another block", async () => {
    const block = await seedParagraph();
    await useEditorStore
      .getState()
      .changeBlockType(block.id, "pageEmbed", { pageId: SOURCE_ID });

    await useEditorStore.getState().changeBlockType(block.id, "paragraph", { html: "<p></p>" });

    expect(await linkedTargets()).toEqual([]);
  });
});
