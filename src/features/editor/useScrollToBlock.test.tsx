import { act, cleanup, render } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FLASH_DURATION_MS } from "@/features/editor/scrollToBlock";
import { useScrollToBlock } from "@/features/editor/useScrollToBlock";
import { useEditorStore } from "@/stores/useEditorStore";

const PAGE_ID = "page-1";
const onMissing = vi.fn();
const scrollIntoView = vi.fn();
let navigateTo: (to: string) => void = () => {};

function Probe() {
  navigateTo = useNavigate();
  useScrollToBlock(PAGE_ID, { onMissing });
  return (
    <div data-block-id="block-1" data-testid="block">
      Heading
    </div>
  );
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Probe />
    </MemoryRouter>,
  );
}

function stubMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({ matches: reduce, addEventListener: vi.fn() }),
  );
}

/** Runs the animation frame the hook waits for. */
const nextFrame = () => act(() => vi.advanceTimersByTimeAsync(20));

beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.scrollIntoView = scrollIntoView;
  stubMotion(false);
  useEditorStore.setState({ loadedPageId: PAGE_ID, isLoading: false });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  useEditorStore.setState({ loadedPageId: null, isLoading: false });
});

describe("useScrollToBlock", () => {
  it("scrolls to the block named by ?block= and flashes it for a moment", async () => {
    const { getByTestId } = renderAt("/p?block=block-1");
    await nextFrame();

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    expect(getByTestId("block")).toHaveAttribute("data-flash");

    await act(() => vi.advanceTimersByTimeAsync(FLASH_DURATION_MS));
    expect(getByTestId("block")).not.toHaveAttribute("data-flash");
  });

  it("does nothing without a ?block= parameter", async () => {
    renderAt("/p");
    await nextFrame();

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(onMissing).not.toHaveBeenCalled();
  });

  it("waits until the page's blocks are loaded", async () => {
    useEditorStore.setState({ isLoading: true });
    renderAt("/p?block=block-1");
    await nextFrame();
    expect(scrollIntoView).not.toHaveBeenCalled();

    act(() => useEditorStore.setState({ isLoading: false }));
    await nextFrame();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("does not scroll to a block of the page that was open before", async () => {
    useEditorStore.setState({ loadedPageId: "page-0" });
    renderAt("/p?block=block-1");
    await nextFrame();

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("reports a block that is not on the page, and stays where it is", async () => {
    renderAt("/p?block=gone");
    await nextFrame();

    expect(onMissing).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("scrolls without a flash under reduced motion", async () => {
    stubMotion(true);
    const { getByTestId } = renderAt("/p?block=block-1");
    await nextFrame();

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
    expect(getByTestId("block")).not.toHaveAttribute("data-flash");
  });

  it("scrolls again when the same link is opened a second time", async () => {
    renderAt("/p?block=block-1");
    await nextFrame();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);

    act(() => navigateTo("/p?block=block-1"));
    await nextFrame();

    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it("does not scroll again when the page reloads its blocks within the same navigation", async () => {
    renderAt("/p?block=block-1");
    await nextFrame();

    act(() => useEditorStore.setState({ isLoading: true }));
    act(() => useEditorStore.setState({ isLoading: false }));
    await nextFrame();

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
