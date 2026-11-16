import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listAllLinks } from "@/api/links";
import * as blocksApi from "@/api/blocks";
import { editorHistory, useEditorStore } from "@/stores/useEditorStore";

const PAGE_ID = "embed-host";
const SOURCE_ID = "embed-source";
const OTHER_ID = "embed-other";

function store() {
  return useEditorStore.getState();
}

/** The pages a block links to, as the Graph View and the backlinks read them. */
async function targetsOf(blockId: string): Promise<string[]> {
  const links = await listAllLinks();
  return links
    .filter((link) => link.sourceBlockId === blockId)
    .map((link) => link.targetPageId);
}

async function loadedParagraph() {
  const block = await blocksApi.createBlock({
    pageId: PAGE_ID,
    type: "paragraph",
    content: { html: "<p></p>" },
  });
  useEditorStore.setState({ blocksById: { [block.id]: block }, loadedPageId: PAGE_ID });
  return block;
}

beforeEach(() => {
  localStorage.clear();
  useEditorStore.setState({ blocksById: {}, loadedPageId: null, isLoading: false });
  editorHistory.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a page embed counts as a link to its page", () => {
  it("adds the link when the embed is created with a page", async () => {
    const block = await store().createBlock({
      pageId: PAGE_ID,
      type: "pageEmbed",
      content: { pageId: SOURCE_ID },
    });

    expect(await targetsOf(block.id)).toEqual([SOURCE_ID]);
  });

  it("adds no link for an embed that has no page yet", async () => {
    const block = await store().createBlock({
      pageId: PAGE_ID,
      type: "pageEmbed",
      content: {},
    });

    expect(await targetsOf(block.id)).toEqual([]);
  });

  it("adds the link when a block is converted to an embed, and drops it when converted back", async () => {
    const block = await loadedParagraph();

    await store().changeBlockType(block.id, "pageEmbed", { pageId: SOURCE_ID });
    expect(await targetsOf(block.id)).toEqual([SOURCE_ID]);

    await store().changeBlockType(block.id, "paragraph", { html: "<p>text</p>" });
    expect(await targetsOf(block.id)).toEqual([]);
  });

  it("moves the link when the embed is pointed at another page", async () => {
    vi.useFakeTimers();
    // As in the app, the page is open, so the new block is loaded into the store.
    useEditorStore.setState({ loadedPageId: PAGE_ID });
    const block = await store().createBlock({
      pageId: PAGE_ID,
      type: "pageEmbed",
      content: {},
    });

    store().updateBlockContent(block.id, { pageId: SOURCE_ID });
    await vi.advanceTimersByTimeAsync(700);
    expect(await targetsOf(block.id)).toEqual([SOURCE_ID]);

    store().updateBlockContent(block.id, { pageId: OTHER_ID, headingBlockId: "heading-1" });
    await vi.advanceTimersByTimeAsync(700);
    expect(await targetsOf(block.id)).toEqual([OTHER_ID]);
  });

  it("does not link a page to itself when it embeds itself", async () => {
    const block = await store().createBlock({
      pageId: PAGE_ID,
      type: "pageEmbed",
      content: { pageId: PAGE_ID },
    });

    expect(await targetsOf(block.id)).toEqual([]);
  });
});
