import { afterEach, describe, expect, it, vi } from "vitest";

import { copyRichText, copyText } from "@/lib/clipboard";

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}

afterEach(() => {
  setClipboard(undefined);
  vi.unstubAllGlobals();
});

describe("copyText", () => {
  it("writes the text and reports success", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    expect(await copyText("hello")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("hello");
  });

  it("reports failure when the browser refuses", async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error("denied")) });
    expect(await copyText("hello")).toBe(false);
  });

  it("reports failure when there is no clipboard API", async () => {
    setClipboard(undefined);
    expect(await copyText("hello")).toBe(false);
  });
});

describe("copyRichText", () => {
  class FakeClipboardItem {
    items: Record<string, Blob>;
    constructor(items: Record<string, Blob>) {
      this.items = items;
    }
  }

  it("writes the markup and the text together", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    setClipboard({ write, writeText: vi.fn() });
    vi.stubGlobal("ClipboardItem", FakeClipboardItem);

    expect(await copyRichText("<b>hi</b>", "hi")).toBe(true);

    const [[item]] = write.mock.calls[0] as [[FakeClipboardItem]];
    expect(Object.keys(item.items).sort()).toEqual(["text/html", "text/plain"]);
    expect(await item.items["text/html"].text()).toBe("<b>hi</b>");
    expect(await item.items["text/plain"].text()).toBe("hi");
  });

  it("falls back to the text when the browser cannot write markup", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });

    expect(await copyRichText("<b>hi</b>", "hi")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("hi");
  });

  it("falls back to the text when writing markup is refused", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ write: vi.fn().mockRejectedValue(new Error("denied")), writeText });
    vi.stubGlobal("ClipboardItem", FakeClipboardItem);

    expect(await copyRichText("<b>hi</b>", "hi")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("hi");
  });

  it("reports failure when nothing can be written", async () => {
    setClipboard(undefined);

    expect(await copyRichText("<b>hi</b>", "hi")).toBe(false);
  });
});
