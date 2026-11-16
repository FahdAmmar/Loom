import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as blocksApi from "@/api/blocks";
import { usePageBlocks } from "@/features/editor/usePageBlocks";
import { useEditorStore } from "@/stores/useEditorStore";
import { makeBlock } from "@/test/fixtures";

beforeEach(() => {
  useEditorStore.setState({ loadedPageId: null, blocksById: {}, isLoading: false });
});
afterEach(() => vi.restoreAllMocks());

describe("usePageBlocks", () => {
  it("has nothing to offer without a page", () => {
    const { result } = renderHook(() => usePageBlocks(null));

    expect(result.current).toEqual({ blocks: [], isLoading: false });
  });

  it("reads another page's blocks through the API, in reading order", async () => {
    const second = makeBlock("paragraph", { html: "second" }, { pageId: "page-2", order: 1 });
    const first = makeBlock("paragraph", { html: "first" }, { pageId: "page-2", order: 0 });
    vi.spyOn(blocksApi, "listBlocks").mockResolvedValue([second, first]);

    const { result } = renderHook(() => usePageBlocks("page-2"));
    expect(result.current.isLoading).toBe(true);

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.blocks.map((b) => b.id)).toEqual([first.id, second.id]);
  });

  it("reads the open page from the editor store, so unsaved text shows", () => {
    const fresh = makeBlock("paragraph", { html: "just typed" }, { pageId: "page-1" });
    useEditorStore.setState({ loadedPageId: "page-1", blocksById: { [fresh.id]: fresh } });
    const spy = vi.spyOn(blocksApi, "listBlocks");

    const { result } = renderHook(() => usePageBlocks("page-1"));

    expect(result.current.blocks).toEqual([fresh]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("offers no blocks when the page cannot be read", async () => {
    vi.spyOn(blocksApi, "listBlocks").mockRejectedValue(new Error("boom"));

    const { result } = renderHook(() => usePageBlocks("page-2"));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.blocks).toEqual([]);
  });
});
