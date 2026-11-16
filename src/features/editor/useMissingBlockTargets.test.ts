import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as blocksApi from "@/api/blocks";
import { useMissingBlockTargets } from "@/features/editor/useMissingBlockTargets";
import { useEditorStore } from "@/stores/useEditorStore";
import { makeBlock } from "@/test/fixtures";
import type { Block } from "@/types/entities";

const chip = (pageId: string, blockId: string) =>
  `<span data-page-link="" data-page-id="${pageId}" data-target-block="${blockId}" data-block-link="">x</span>`;

function open(...blocks: Block[]) {
  useEditorStore.setState({
    loadedPageId: "page-1",
    isLoading: false,
    blocksById: Object.fromEntries(blocks.map((b) => [b.id, b])),
  });
}

beforeEach(() => {
  useEditorStore.setState({ loadedPageId: null, blocksById: {}, isLoading: false });
});
afterEach(() => vi.restoreAllMocks());

describe("useMissingBlockTargets", () => {
  it("finds nothing when the page has no links to blocks", async () => {
    open(makeBlock("paragraph", { html: "<p>plain</p>" }));
    const spy = vi.spyOn(blocksApi, "listBlocks");

    const { result } = renderHook(() => useMissingBlockTargets("page-1"));

    await waitFor(() => expect(result.current.size).toBe(0));
    expect(spy).not.toHaveBeenCalled();
  });

  it("finds a block of another page that is gone, reading that page through the API", async () => {
    const alive = makeBlock(
      "paragraph",
      { html: "alive" },
      { id: "block-alive", pageId: "page-2" },
    );
    open(
      makeBlock("paragraph", {
        html: `<p>${chip("page-2", "block-alive")}${chip("page-2", "block-gone")}</p>`,
      }),
    );
    const spy = vi.spyOn(blocksApi, "listBlocks").mockResolvedValue([alive]);

    const { result } = renderHook(() => useMissingBlockTargets("page-1"));

    await waitFor(() => expect(result.current).toEqual(new Set(["block-gone"])));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("page-2");
  });

  it("finds a block of the open page that is gone, from the store", async () => {
    open(makeBlock("paragraph", { html: `<p>${chip("page-1", "block-gone")}</p>` }));
    const spy = vi.spyOn(blocksApi, "listBlocks");

    const { result } = renderHook(() => useMissingBlockTargets("page-1"));

    await waitFor(() => expect(result.current).toEqual(new Set(["block-gone"])));
    expect(spy).not.toHaveBeenCalled();
  });

  it("notices a block being deleted, and coming back with the undo", async () => {
    const target = makeBlock("paragraph", { html: "target" }, { id: "block-target" });
    const linker = makeBlock("paragraph", { html: `<p>${chip("page-1", "block-target")}</p>` });
    open(linker, target);
    const { result } = renderHook(() => useMissingBlockTargets("page-1"));
    await waitFor(() => expect(result.current.size).toBe(0));

    act(() => open(linker));
    await waitFor(() => expect(result.current).toEqual(new Set(["block-target"])), {
      timeout: 2_000,
    });

    act(() => open(linker, target));
    await waitFor(() => expect(result.current.size).toBe(0), { timeout: 2_000 });
  });

  it("does not judge links into a page whose blocks cannot be read", async () => {
    open(makeBlock("paragraph", { html: `<p>${chip("page-2", "block-x")}</p>` }));
    const spy = vi.spyOn(blocksApi, "listBlocks").mockRejectedValue(new Error("boom"));

    const { result } = renderHook(() => useMissingBlockTargets("page-1"));

    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(result.current.size).toBe(0);
  });

  it("waits for the page to be loaded before judging anything", async () => {
    useEditorStore.setState({ loadedPageId: "page-9", isLoading: false, blocksById: {} });

    const { result } = renderHook(() => useMissingBlockTargets("page-1"));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(result.current.size).toBe(0);
  });
});
