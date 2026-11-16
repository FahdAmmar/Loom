import { DndContext } from "@dnd-kit/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { BlockList } from "@/features/editor/components/BlockList";
import { EditorFocusProvider } from "@/features/editor/EditorFocusContext";
import { useEditorStore } from "@/stores/useEditorStore";
import { usePageStore } from "@/stores/usePageStore";
import { makeBlock, makePage } from "@/test/fixtures";
import type { Block } from "@/types/entities";

const PAGE_ID = "page-1";

class FakeClipboardItem {
  items: Record<string, Blob>;
  constructor(items: Record<string, Blob>) {
    this.items = items;
  }
}

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}

function seed(...blocks: Block[]) {
  useEditorStore.setState({ blocksById: Object.fromEntries(blocks.map((b) => [b.id, b])) });
}

function renderList() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <EditorFocusProvider>
          <DndContext>
            <BlockList pageId={PAGE_ID} />
          </DndContext>
        </EditorFocusProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

async function openBlockMenu() {
  fireEvent.keyDown(screen.getByRole("button", { name: "Block options" }), { key: "Enter" });
  return screen.findByRole("menuitem", { name: "Copy link to block" });
}

async function payloadOfLastCopy(write: ReturnType<typeof vi.fn>) {
  await waitFor(() => expect(write).toHaveBeenCalled());
  const [[item]] = write.mock.calls[0] as [[FakeClipboardItem]];
  return {
    html: await item.items["text/html"].text(),
    text: await item.items["text/plain"].text(),
  };
}

beforeEach(() => {
  useEditorStore.getState().clear();
  usePageStore.setState({
    pagesById: { [PAGE_ID]: makePage({ id: PAGE_ID, title: "Shopping" }) },
  });
  vi.stubGlobal("ClipboardItem", FakeClipboardItem);
});
afterEach(() => {
  cleanup();
  useEditorStore.getState().clear();
  vi.unstubAllGlobals();
  setClipboard(undefined);
});

describe("Copy link to block", () => {
  it("puts the chip and [[Title^blockId]] on the clipboard", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    setClipboard({ write, writeText: vi.fn() });
    const block = makeBlock("paragraph", { html: "<p>Buy milk</p>" }, { pageId: PAGE_ID });
    seed(block);
    renderList();

    fireEvent.click(await openBlockMenu());

    const { html, text } = await payloadOfLastCopy(write);
    expect(text).toBe(`[[Shopping^${block.id}]]`);
    expect(html).toBe(
      `<span data-page-link="" data-page-id="${PAGE_ID}" data-target-block="${block.id}" data-heading="Buy milk" data-block-link="" class="page-link-chip">↗ Shopping › Buy milk</span>`,
    );
    expect(await screen.findByText("Link to block copied.")).toBeInTheDocument();
  });

  it("works from the keyboard", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    setClipboard({ write, writeText: vi.fn() });
    seed(makeBlock("paragraph", { html: "<p>Buy milk</p>" }, { pageId: PAGE_ID }));
    renderList();

    fireEvent.keyDown(await openBlockMenu(), { key: "Enter" });

    await waitFor(() => expect(write).toHaveBeenCalled());
  });

  it("names a block with no text by its type", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    setClipboard({ write, writeText: vi.fn() });
    seed(makeBlock("divider", {}, { pageId: PAGE_ID }));
    renderList();

    fireEvent.click(await openBlockMenu());

    const { html } = await payloadOfLastCopy(write);
    expect(html).toContain('data-heading="Divider"');
  });

  it("only copies the text when the browser cannot write markup", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    vi.unstubAllGlobals();
    const block = makeBlock("paragraph", { html: "<p>Buy milk</p>" }, { pageId: PAGE_ID });
    seed(block);
    renderList();

    fireEvent.click(await openBlockMenu());

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`[[Shopping^${block.id}]]`));
  });

  it("says so when nothing can be copied", async () => {
    setClipboard(undefined);
    vi.unstubAllGlobals();
    seed(makeBlock("paragraph", { html: "<p>Buy milk</p>" }, { pageId: PAGE_ID }));
    renderList();

    fireEvent.click(await openBlockMenu());

    expect(await screen.findByText("Couldn't copy the link.")).toBeInTheDocument();
  });
});
