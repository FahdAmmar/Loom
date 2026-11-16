import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as blocksApi from "@/api/blocks";
import { usePageHeadings } from "@/features/editor/usePageHeadings";
import { useEditorStore } from "@/stores/useEditorStore";
import { makeBlock } from "@/test/fixtures";

const heading = (pageId: string, text: string, order: number) =>
  makeBlock("heading1", { html: text }, { pageId, order });

beforeEach(() => {
  useEditorStore.setState({ loadedPageId: null, blocksById: {}, isLoading: false });
});
afterEach(() => vi.restoreAllMocks());

describe("usePageHeadings", () => {
  it("has nothing to offer without a page", () => {
    const { result } = renderHook(() => usePageHeadings(null));

    expect(result.current).toEqual({ items: [], isLoading: false });
  });

  it("reads another page's headings through the API", async () => {
    const intro = heading("page-2", "Intro", 0);
    const spy = vi
      .spyOn(blocksApi, "listBlocks")
      .mockResolvedValue([
        intro,
        makeBlock("paragraph", { html: "text" }, { pageId: "page-2", order: 1 }),
      ]);

    const { result } = renderHook(() => usePageHeadings("page-2"));
    expect(result.current.isLoading).toBe(true);

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(spy).toHaveBeenCalledWith("page-2");
    expect(result.current.items).toEqual([{ blockId: intro.id, level: 1, text: "Intro" }]);
  });

  it("reads the open page from the editor store, so unsaved headings show", () => {
    const fresh = heading("page-1", "Just typed", 0);
    useEditorStore.setState({
      loadedPageId: "page-1",
      blocksById: { [fresh.id]: fresh },
    });
    const spy = vi.spyOn(blocksApi, "listBlocks");

    const { result } = renderHook(() => usePageHeadings("page-1"));

    expect(result.current.items.map((item) => item.text)).toEqual(["Just typed"]);
    expect(result.current.isLoading).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it("offers no headings when the blocks cannot be read", async () => {
    vi.spyOn(blocksApi, "listBlocks").mockRejectedValue(new Error("boom"));

    const { result } = renderHook(() => usePageHeadings("page-2"));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.items).toEqual([]);
  });

  it("ignores an answer that arrives after the page changed", async () => {
    let resolveFirst: (blocks: ReturnType<typeof heading>[]) => void = () => {};
    const stale = heading("page-2", "Stale", 0);
    const current = heading("page-3", "Current", 0);
    vi.spyOn(blocksApi, "listBlocks").mockImplementation((pageId: string) =>
      pageId === "page-2"
        ? new Promise((resolve) => (resolveFirst = resolve))
        : Promise.resolve([current]),
    );

    const { result, rerender } = renderHook(({ id }) => usePageHeadings(id), {
      initialProps: { id: "page-2" },
    });
    rerender({ id: "page-3" });
    await waitFor(() => expect(result.current.items.map((i) => i.text)).toEqual(["Current"]));

    await act(async () => resolveFirst([stale]));

    expect(result.current.items.map((item) => item.text)).toEqual(["Current"]);
  });

  it("forgets the headings once the menu closes", async () => {
    vi.spyOn(blocksApi, "listBlocks").mockResolvedValue([heading("page-2", "Intro", 0)]);
    const { result, rerender } = renderHook(({ id }) => usePageHeadings(id), {
      initialProps: { id: "page-2" as string | null },
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    rerender({ id: null });
    expect(result.current.items).toEqual([]);

    rerender({ id: "page-2" });
    expect(result.current.isLoading).toBe(true);
  });
});
