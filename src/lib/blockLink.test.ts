import { describe, expect, it } from "vitest";

import {
  blockLinkHtml,
  blockLinkText,
  collectBlockLinkTargets,
  findMissingBlockIds,
  markMissingLinkTargets,
  type BlockLinkTarget,
} from "@/lib/blockLink";
import { makeBlock } from "@/test/fixtures";

const target: BlockLinkTarget = {
  pageId: "page-1",
  pageTitle: "Shopping",
  blockId: "block-7",
  label: "Buy milk",
};

describe("blockLinkText", () => {
  it("is [[Title^blockId]]", () => {
    expect(blockLinkText(target)).toBe("[[Shopping^block-7]]");
  });

  it("drops brackets from the title so the wikilink stays well formed", () => {
    expect(blockLinkText({ ...target, pageTitle: "Notes [draft]" })).toBe(
      "[[Notes draft^block-7]]",
    );
  });
});

describe("blockLinkHtml", () => {
  it("is the chip the editor renders for a block link", () => {
    expect(blockLinkHtml(target)).toBe(
      '<span data-page-link="" data-page-id="page-1" data-target-block="block-7" data-heading="Buy milk" data-block-link="" class="page-link-chip">↗ Shopping › Buy milk</span>',
    );
  });

  it("escapes quotes and angle brackets in the title and the label", () => {
    const html = blockLinkHtml({ ...target, pageTitle: 'A "b" <i>', label: 'say "hi" <b>' });
    const chip = new DOMParser().parseFromString(html, "text/html").body.firstElementChild;

    expect(chip?.querySelector("b, i")).toBeNull();
    expect(chip?.getAttribute("data-heading")).toBe('say "hi" <b>');
    expect(chip?.textContent).toBe('↗ A "b" <i> › say "hi" <b>');
  });
});

describe("collectBlockLinkTargets", () => {
  it("groups the linked blocks by page and skips links to whole pages", () => {
    const blocks = [
      makeBlock("paragraph", {
        html: '<p><span data-page-link="" data-page-id="p2" data-target-block="b1">x</span><span data-page-link="" data-page-id="p3">y</span></p>',
      }),
      makeBlock("paragraph", {
        html: '<span data-page-link="" data-page-id="p2" data-target-block="b2">x</span><span data-page-link="" data-page-id="p2" data-target-block="b1">x</span>',
      }),
      makeBlock("divider", {}),
    ];

    expect(collectBlockLinkTargets(blocks)).toEqual(new Map([["p2", new Set(["b1", "b2"])]]));
  });
});

describe("findMissingBlockIds", () => {
  const targets = new Map([["p2", new Set(["b1", "b2"])]]);

  it("returns the linked blocks that are not on their page", () => {
    const existing = new Map([["p2", new Set(["b1"])]]);

    expect(findMissingBlockIds(targets, existing)).toEqual(new Set(["b2"]));
  });

  it("does not judge a page whose blocks are unknown", () => {
    expect(findMissingBlockIds(targets, new Map())).toEqual(new Set());
  });
});

describe("markMissingLinkTargets", () => {
  const hints = { heading: "Heading not found", block: "Block not found" };
  const blockChip = blockLinkHtml({ ...target, blockId: "block-gone" });
  const headingChip =
    '<span data-page-link="" data-page-id="page-1" data-target-block="block-gone" data-heading="Intro" class="page-link-chip">↗ Shopping › Intro</span>';
  const pageChip =
    '<span data-page-link="" data-page-id="page-1" class="page-link-chip">↗ Shopping</span>';
  const gone = new Set(["block-gone"]);

  /** The first chip of `html`, as an element of the test document (jest-dom needs a window). */
  function markedChip(html: string): Element {
    const container = document.createElement("div");
    container.innerHTML = html;
    const chip = container.querySelector("[data-page-link]");
    if (!chip) throw new Error("no chip");
    return chip;
  }

  it("marks a link to a block that is gone, with the block hint", () => {
    const chip = markedChip(markMissingLinkTargets(`<p>${blockChip}</p>`, gone, hints));

    expect(chip).toHaveClass("page-link-chip", "page-link-chip--missing");
    expect(chip).toHaveAttribute("title", "Block not found");
  });

  it("gives a link to a heading the heading hint", () => {
    const chip = markedChip(markMissingLinkTargets(`<p>${headingChip}</p>`, gone, hints));

    expect(chip).toHaveAttribute("title", "Heading not found");
  });

  it("keeps the chip's text and target, so undoing the deletion restores the link", () => {
    const chip = markedChip(markMissingLinkTargets(`<p>${blockChip}</p>`, gone, hints));

    expect(chip).toHaveTextContent("↗ Shopping › Buy milk");
    expect(chip).toHaveAttribute("data-target-block", "block-gone");
  });

  it("leaves a link to a block that exists, and a link to a whole page, alone", () => {
    const html = `<p>${blockChip}${pageChip}</p>`;

    expect(markMissingLinkTargets(html, new Set(["another-block"]), hints)).toBe(html);
  });

  it("returns the same text when nothing is missing", () => {
    const html = `<p>${blockChip}</p>`;

    expect(markMissingLinkTargets(html, new Set(), hints)).toBe(html);
  });

  it("marks only the chips whose block is gone and keeps the rest of the text", () => {
    const kept = blockLinkHtml({ ...target, blockId: "block-kept" });
    const result = markMissingLinkTargets(
      `<p>a <strong>b</strong> ${blockChip} ${kept}</p>`,
      gone,
      hints,
    );

    expect(result).toContain("<strong>b</strong>");
    expect(result.match(/page-link-chip--missing/g)).toHaveLength(1);
  });
});
