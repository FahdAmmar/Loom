import { describe, expect, it } from "vitest";

import { isSplitPageGone, resolveSplitPage, SPLIT_MIN_WIDTH_PX } from "@/lib/splitView";
import { makePage } from "@/test/fixtures";

const pagesById = {
  a: makePage({ id: "a" }),
  b: makePage({ id: "b" }),
};

describe("resolveSplitPage", () => {
  it("returns the chosen page when it is another live page", () => {
    expect(resolveSplitPage({ mainPageId: "a", splitPageId: "b", pagesById })?.id).toBe("b");
  });

  it("returns null when no second page is chosen", () => {
    expect(resolveSplitPage({ mainPageId: "a", splitPageId: null, pagesById })).toBeNull();
  });

  it("returns null when the second page is the one on screen", () => {
    expect(resolveSplitPage({ mainPageId: "a", splitPageId: "a", pagesById })).toBeNull();
  });

  it("returns null when the second page no longer exists", () => {
    expect(resolveSplitPage({ mainPageId: "a", splitPageId: "gone", pagesById })).toBeNull();
  });
});

describe("isSplitPageGone", () => {
  it("is true only once pages are loaded and the page is missing", () => {
    expect(isSplitPageGone("gone", pagesById, true)).toBe(true);
    expect(isSplitPageGone("gone", pagesById, false)).toBe(false);
    expect(isSplitPageGone("b", pagesById, true)).toBe(false);
    expect(isSplitPageGone(null, pagesById, true)).toBe(false);
  });
});

describe("SPLIT_MIN_WIDTH_PX", () => {
  it("is the laptop breakpoint the task asks for", () => {
    expect(SPLIT_MIN_WIDTH_PX).toBe(1024);
  });
});
