import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StaticBlockText } from "@/features/editor/components/StaticBlockText";
import { MissingBlockLinksContext } from "@/features/editor/useMissingBlockLinks";
import { blockLinkHtml } from "@/lib/blockLink";

afterEach(cleanup);

const CHIP = blockLinkHtml({
  pageId: "page-2",
  pageTitle: "Shopping",
  blockId: "block-gone",
  label: "Buy milk",
});

function renderStatic(missing: ReadonlySet<string>) {
  const view = render(
    <MemoryRouter>
      <MissingBlockLinksContext.Provider value={missing}>
        <StaticBlockText
          html={`<p>See ${CHIP}</p>`}
          emptyLabel="Empty"
          contentLabel="Block"
          onActivate={vi.fn()}
        />
      </MissingBlockLinksContext.Provider>
    </MemoryRouter>,
  );
  return view.container.querySelector<HTMLElement>("[data-page-link]");
}

// Regression: blocks are drawn as static text until someone edits them, so a chip in one that was
// never opened did not show that its block was gone; only the live editor knew.
describe("a chip in a block that has no editor yet", () => {
  it("is marked, with a hint, when its block is gone", () => {
    const chip = renderStatic(new Set(["block-gone"]));

    expect(chip).toHaveClass("page-link-chip--missing");
    expect(chip).toHaveAttribute("title", "Block not found");
  });

  it("is left alone while its block exists", () => {
    const chip = renderStatic(new Set());

    expect(chip).not.toHaveClass("page-link-chip--missing");
    expect(chip).not.toHaveAttribute("title");
  });

  it("still carries the target, so a click opens the page with the note", () => {
    const chip = renderStatic(new Set(["block-gone"]));

    expect(chip).toHaveAttribute("data-target-block", "block-gone");
    expect(chip).toHaveAttribute("data-page-id", "page-2");
  });
});
