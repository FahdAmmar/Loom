import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { BlockTextEditor } from "@/features/editor/components/BlockTextEditor";
import { EditorFocusProvider } from "@/features/editor/EditorFocusContext";
import { MissingBlockLinksContext } from "@/features/editor/useMissingBlockLinks";
import { blockLinkHtml } from "@/lib/blockLink";

afterEach(cleanup);

const BLOCK_CHIP = blockLinkHtml({
  pageId: "page-2",
  pageTitle: "Shopping",
  blockId: "block-gone",
  label: "Buy milk",
});
const HEADING_CHIP =
  '<span data-page-link="" data-page-id="page-2" data-target-block="block-gone" data-heading="Intro" class="page-link-chip">↗ Shopping › Intro</span>';
const PAGE_CHIP =
  '<span data-page-link="" data-page-id="page-2" class="page-link-chip">↗ Shopping</span>';

function renderEditor(html: string, missing: ReadonlySet<string>) {
  const tree = (ids: ReadonlySet<string>) => (
    <MemoryRouter>
      <ToastProvider>
        <EditorFocusProvider>
          <MissingBlockLinksContext.Provider value={ids}>
            <BlockTextEditor
              blockId="block-1"
              html={`<p>See ${html}</p>`}
              onChange={vi.fn()}
              onEnter={vi.fn()}
              onBackspaceEmpty={vi.fn()}
              onArrowUp={vi.fn()}
              onArrowDown={vi.fn()}
              onSlashStateChange={vi.fn()}
              onSlashKeyDown={vi.fn(() => false)}
            />
          </MissingBlockLinksContext.Provider>
        </EditorFocusProvider>
      </ToastProvider>
    </MemoryRouter>
  );
  const view = render(tree(missing));
  return { ...view, setMissing: (ids: ReadonlySet<string>) => view.rerender(tree(ids)) };
}

async function chip(): Promise<HTMLElement> {
  return waitFor(() => {
    const element = document.querySelector<HTMLElement>("[data-page-link]");
    if (!element) throw new Error("chip not drawn yet");
    return element;
  });
}

describe("a chip whose block is gone", () => {
  it("is marked, with a hint, and still points at the page", async () => {
    renderEditor(BLOCK_CHIP, new Set(["block-gone"]));

    await waitFor(async () => expect(await chip()).toHaveClass("page-link-chip--missing"));
    expect(await chip()).toHaveAttribute("title", "Block not found");
    expect(await chip()).toHaveAttribute("data-page-id", "page-2");
  });

  it("says heading, not block, for a link to a heading", async () => {
    renderEditor(HEADING_CHIP, new Set(["block-gone"]));

    await waitFor(async () =>
      expect(await chip()).toHaveAttribute("title", "Heading not found"),
    );
  });

  it("is left alone while its block exists", async () => {
    renderEditor(BLOCK_CHIP, new Set());

    expect(await chip()).not.toHaveClass("page-link-chip--missing");
    // The chip keeps the page title as its tooltip, as every chip does.
    expect(await chip()).toHaveAttribute("title", "Shopping");
  });

  it("is left alone when it links to a whole page", async () => {
    renderEditor(PAGE_CHIP, new Set(["block-gone"]));

    expect(await chip()).not.toHaveClass("page-link-chip--missing");
  });

  it("follows the block coming back, as when its deletion is undone", async () => {
    const { setMissing } = renderEditor(BLOCK_CHIP, new Set(["block-gone"]));
    await waitFor(async () => expect(await chip()).toHaveClass("page-link-chip--missing"));

    setMissing(new Set());

    await waitFor(async () => expect(await chip()).not.toHaveClass("page-link-chip--missing"));
  });

  it("keeps the text of the chip, so nothing is lost", async () => {
    renderEditor(BLOCK_CHIP, new Set(["block-gone"]));

    await waitFor(async () => expect(await chip()).toHaveTextContent("↗ Shopping › Buy milk"));
    expect(screen.getByText(/See/)).toBeInTheDocument();
  });
});
