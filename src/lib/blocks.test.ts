import { describe, expect, it } from "vitest";

import {
  BLOCK_LINK_LABEL_LENGTH,
  blockLinkLabel,
  buildHighlightedSnippet,
  buildSnippet,
  extractBlockLinkTargetsFromHtml,
  extractPageLinkIdsFromHtml,
  extractPlainText,
  getDescendantBlockIds,
  getOrderedBlocks,
  getReadingOrderBlocks,
  groupIntoRuns,
  updateWikilinkTitlesInHtml,
} from "@/lib/blocks";
import { makeBlock } from "@/test/fixtures";

describe("extractPageLinkIdsFromHtml", () => {
  it("returns an empty array when there are no links", () => {
    expect(extractPageLinkIdsFromHtml("<p>just text</p>")).toEqual([]);
  });

  it("extracts a single wikilink chip's target id", () => {
    const html =
      '<span data-page-link data-page-id="page-42" class="page-link-chip">↗ Notes</span>';
    expect(extractPageLinkIdsFromHtml(html)).toEqual(["page-42"]);
  });

  it("extracts multiple chips regardless of attribute order", () => {
    const html =
      '<p>See <span data-page-id="page-1" data-page-link>A</span> and ' +
      '<span data-page-link data-page-id="page-2">B</span></p>';
    expect(extractPageLinkIdsFromHtml(html)).toEqual(["page-1", "page-2"]);
  });

  it("reads a chip that points at a heading, even when the heading text holds a >", () => {
    const html =
      '<span data-heading="a > b" data-target-block="block-1" data-page-link data-page-id="page-7">↗ Notes › a &gt; b</span>';
    expect(extractPageLinkIdsFromHtml(html)).toEqual(["page-7"]);
  });

  it("ignores a span with data-page-id but no data-page-link marker", () => {
    const html = '<span data-page-id="page-1">not a real chip</span>';
    expect(extractPageLinkIdsFromHtml(html)).toEqual([]);
  });
});

describe("updateWikilinkTitlesInHtml", () => {
  it("rewrites the displayed title of a matching chip", () => {
    const html =
      '<span data-page-link data-page-id="page-1" class="page-link-chip">↗ Old</span>';
    const result = updateWikilinkTitlesInHtml(html, "page-1", "New");
    expect(result).toBe(
      '<span data-page-link data-page-id="page-1" class="page-link-chip">↗ New</span>',
    );
  });

  it("leaves chips pointing at a different page untouched", () => {
    const html =
      '<span data-page-link data-page-id="page-2" class="page-link-chip">↗ Old</span>';
    const result = updateWikilinkTitlesInHtml(html, "page-1", "New");
    expect(result).toBe(html);
  });

  it("only updates the matching chip when several point at different pages", () => {
    const html =
      '<p>See <span data-page-link data-page-id="page-1">↗ Old A</span> and ' +
      '<span data-page-link data-page-id="page-2">↗ Old B</span></p>';
    const result = updateWikilinkTitlesInHtml(html, "page-1", "New A");
    expect(result).toBe(
      '<p>See <span data-page-link data-page-id="page-1">↗ New A</span> and ' +
        '<span data-page-link data-page-id="page-2">↗ Old B</span></p>',
    );
  });

  it("updates every chip pointing at the same page when there are several", () => {
    const html =
      '<span data-page-link data-page-id="page-1">↗ Old</span> and again ' +
      '<span data-page-link data-page-id="page-1">↗ Old</span>';
    const result = updateWikilinkTitlesInHtml(html, "page-1", "New");
    expect(result).toBe(
      '<span data-page-link data-page-id="page-1">↗ New</span> and again ' +
        '<span data-page-link data-page-id="page-1">↗ New</span>',
    );
  });

  it("works regardless of attribute order", () => {
    const html =
      '<span data-page-id="page-1" data-page-link class="page-link-chip">↗ Old</span>';
    const result = updateWikilinkTitlesInHtml(html, "page-1", "New");
    expect(result).toContain("↗ New");
    expect(result).not.toContain("Old");
  });

  it("keeps the heading of a chip that points at one", () => {
    const html =
      '<span data-page-link data-page-id="page-1" data-target-block="block-1" data-heading="Q4 goals">↗ Old › Q4 goals</span>';
    expect(updateWikilinkTitlesInHtml(html, "page-1", "New")).toBe(
      '<span data-page-link data-page-id="page-1" data-target-block="block-1" data-heading="Q4 goals">↗ New › Q4 goals</span>',
    );
  });

  it("does not cut the chip at a > inside a heading attribute", () => {
    const html =
      '<span data-heading="a > b" data-page-link data-page-id="page-1" data-target-block="block-1">↗ Old › a &gt; b</span>';
    expect(updateWikilinkTitlesInHtml(html, "page-1", "New")).toBe(
      '<span data-heading="a > b" data-page-link data-page-id="page-1" data-target-block="block-1">↗ New › a &gt; b</span>',
    );
  });

  it("escapes markup in the new title", () => {
    const html = '<span data-page-link data-page-id="page-1">↗ Old</span>';
    expect(updateWikilinkTitlesInHtml(html, "page-1", "<b>New</b>")).toBe(
      '<span data-page-link data-page-id="page-1">↗ &lt;b&gt;New&lt;/b&gt;</span>',
    );
  });

  it("returns the html unchanged when there's no matching chip", () => {
    const html = "<p>No links here.</p>";
    expect(updateWikilinkTitlesInHtml(html, "page-1", "New")).toBe(html);
  });

  it("is safe against regex-special characters in the page id", () => {
    const html = '<span data-page-link data-page-id="page-(1)">↗ Old</span>';
    const result = updateWikilinkTitlesInHtml(html, "page-(1)", "New");
    expect(result).toBe('<span data-page-link data-page-id="page-(1)">↗ New</span>');
  });
});

describe("extractPlainText", () => {
  it("strips HTML tags from text-bearing blocks", () => {
    const block = makeBlock("paragraph", { html: "<p>Hello <strong>world</strong></p>" });
    expect(extractPlainText(block)).toBe("Hello world");
  });

  it("collapses repeated whitespace left behind by stripped tags", () => {
    const block = makeBlock("paragraph", { html: "<p>a</p><p>b</p>" });
    expect(extractPlainText(block)).toBe("a b");
  });

  it("returns code content verbatim for code blocks", () => {
    const block = makeBlock("code", { code: "const x = 1;", language: "ts" });
    expect(extractPlainText(block)).toBe("const x = 1;");
  });

  it("flattens table rows into a single string", () => {
    const block = makeBlock("table", {
      rows: [
        ["Name", "Status"],
        ["Alice", "Done"],
      ],
    });
    expect(extractPlainText(block)).toBe("Name Status Alice Done");
  });

  it("combines alt and caption for image blocks", () => {
    const block = makeBlock("image", { url: "x.png", alt: "A cat", caption: "so fluffy" });
    expect(extractPlainText(block)).toBe("A cat so fluffy");
  });

  it("omits a missing alt or caption instead of leaving a gap", () => {
    const block = makeBlock("image", { url: "x.png", caption: "only a caption" });
    expect(extractPlainText(block)).toBe("only a caption");
  });

  it("flattens board columns and card titles", () => {
    const block = makeBlock("board", {
      columns: [
        { id: "c1", title: "To Do", color: "gold", cards: [{ id: "k1", title: "Ship it" }] },
        { id: "c2", title: "Done", color: "mint", cards: [] },
      ],
    });
    expect(extractPlainText(block)).toBe("To Do Ship it Done");
  });

  it("returns an empty string for an unrecognized content shape", () => {
    const block = makeBlock("divider", {});
    expect(extractPlainText(block)).toBe("");
  });
});

describe("getOrderedBlocks", () => {
  it("filters by page and sorts by order", () => {
    const b1 = makeBlock("paragraph", { html: "1" }, { pageId: "p1", order: 2 });
    const b2 = makeBlock("paragraph", { html: "2" }, { pageId: "p1", order: 0 });
    const b3 = makeBlock("paragraph", { html: "3" }, { pageId: "p1", order: 1 });
    const otherPage = makeBlock("paragraph", { html: "x" }, { pageId: "p2", order: 0 });
    const blocksById = Object.fromEntries([b1, b2, b3, otherPage].map((b) => [b.id, b]));

    const result = getOrderedBlocks(blocksById, "p1");
    expect(result.map((b) => b.content.html)).toEqual(["2", "3", "1"]);
  });

  it("defaults to top-level blocks (parentBlockId null)", () => {
    const top = makeBlock("paragraph", { html: "top" }, { pageId: "p1", parentBlockId: null });
    const nested = makeBlock(
      "bulletList",
      { html: "nested" },
      { pageId: "p1", parentBlockId: "toggle-1" },
    );
    const blocksById = { [top.id]: top, [nested.id]: nested };

    expect(getOrderedBlocks(blocksById, "p1").map((b) => b.id)).toEqual([top.id]);
  });

  it("returns a toggle's children when given its id as parentBlockId", () => {
    const child = makeBlock(
      "bulletList",
      { html: "child" },
      { pageId: "p1", parentBlockId: "toggle-1" },
    );
    const blocksById = { [child.id]: child };
    expect(getOrderedBlocks(blocksById, "p1", "toggle-1").map((b) => b.id)).toEqual([child.id]);
  });
});

describe("getDescendantBlockIds", () => {
  it("returns a toggle's nested children recursively", () => {
    const toggle = makeBlock("toggle", { html: "Toggle" }, { id: "toggle-1" });
    const child = makeBlock(
      "bulletList",
      { html: "child" },
      { id: "child-1", parentBlockId: "toggle-1" },
    );
    const grandchild = makeBlock(
      "bulletList",
      { html: "grandchild" },
      { id: "grandchild-1", parentBlockId: "child-1" },
    );
    const blocksById = {
      [toggle.id]: toggle,
      [child.id]: child,
      [grandchild.id]: grandchild,
    };

    expect(getDescendantBlockIds(blocksById, "toggle-1").sort()).toEqual(
      ["child-1", "grandchild-1"].sort(),
    );
  });

  it("returns an empty array for a block with no children", () => {
    const block = makeBlock("paragraph", { html: "leaf" }, { id: "leaf-1" });
    expect(getDescendantBlockIds({ [block.id]: block }, "leaf-1")).toEqual([]);
  });
});

describe("groupIntoRuns", () => {
  it("groups consecutive same-type list blocks into one run", () => {
    const blocks = [
      makeBlock("bulletList", { html: "a" }),
      makeBlock("bulletList", { html: "b" }),
      makeBlock("bulletList", { html: "c" }),
    ];
    const runs = groupIntoRuns(blocks);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ kind: "list", type: "bulletList" });
    if (runs[0].kind === "list") expect(runs[0].blocks).toHaveLength(3);
  });

  it("starts a new run when the list type changes", () => {
    const blocks = [
      makeBlock("bulletList", { html: "a" }),
      makeBlock("numberedList", { html: "b" }),
    ];
    const runs = groupIntoRuns(blocks);
    expect(runs).toHaveLength(2);
  });

  it("does not merge lists separated by a non-list block", () => {
    const blocks = [
      makeBlock("bulletList", { html: "a" }),
      makeBlock("paragraph", { html: "interrupts" }),
      makeBlock("bulletList", { html: "b" }),
    ];
    const runs = groupIntoRuns(blocks);
    expect(runs).toHaveLength(3);
    expect(runs.map((r) => r.kind)).toEqual(["list", "single", "list"]);
  });

  it("treats non-list block types as their own single-block run", () => {
    const blocks = [makeBlock("heading1", { html: "Title" }), makeBlock("table", { rows: [] })];
    const runs = groupIntoRuns(blocks);
    expect(runs).toEqual([
      { kind: "single", block: blocks[0] },
      { kind: "single", block: blocks[1] },
    ]);
  });

  it("returns an empty array for no blocks", () => {
    expect(groupIntoRuns([])).toEqual([]);
  });
});

describe("extractPlainText for math", () => {
  it("returns the LaTeX source so equations are searchable", () => {
    expect(extractPlainText(makeBlock("math", { latex: "\\alpha + \\beta" }))).toBe(
      "\\alpha + \\beta",
    );
  });
});

describe("buildSnippet / buildHighlightedSnippet", () => {
  it("returns the whole text, without ellipses, when it is short", () => {
    expect(buildSnippet("a needle early", 2, 6)).toBe("a needle early");
    expect(buildHighlightedSnippet("a needle early", 2, 6)).toEqual({
      snippet: "a needle early",
      matchStart: 2,
    });
  });

  it("adds an ellipsis on each side that was cut", () => {
    const text = `${"x".repeat(100)}needle${"y".repeat(100)}`;
    const { snippet, matchStart } = buildHighlightedSnippet(text, 100, 6);

    expect(snippet.startsWith("…")).toBe(true);
    expect(snippet.endsWith("…")).toBe(true);
    expect(snippet.slice(matchStart, matchStart + 6)).toBe("needle");
  });

  // Regression: the excerpt is trimmed, so a window that begins on a space used to
  // leave the reported match start one character too far to the right.
  it("keeps matchStart on the match when the cut falls on whitespace", () => {
    const text = `${"filler words ".repeat(12)}zebra appears late`;
    const index = text.indexOf("zebra");
    expect(text[index - 40]).toBe(" "); // the window starts on a space

    const { snippet, matchStart } = buildHighlightedSnippet(text, index, 5);
    expect(snippet.slice(matchStart, matchStart + 5)).toBe("zebra");
  });

  it("never reports a start inside the leading ellipsis", () => {
    const text = `${" ".repeat(60)}needle`;
    const { snippet, matchStart } = buildHighlightedSnippet(text, 60, 6);
    expect(snippet.slice(matchStart, matchStart + 6)).toBe("needle");
  });
});

describe("blockLinkLabel", () => {
  it("is the text of a short block", () => {
    expect(blockLinkLabel(makeBlock("paragraph", { html: "<p>Hello <b>world</b></p>" }))).toBe(
      "Hello world",
    );
  });

  it("cuts a long block at the limit and adds an ellipsis", () => {
    const label = blockLinkLabel(makeBlock("paragraph", { html: "a".repeat(100) }));

    expect(label).toBe(`${"a".repeat(BLOCK_LINK_LABEL_LENGTH)}…`);
  });

  it("does not leave a space before the ellipsis", () => {
    const label = blockLinkLabel(makeBlock("paragraph", { html: "word ".repeat(40) }));

    expect(label.endsWith("word…")).toBe(true);
    expect(Array.from(label).length).toBeLessThanOrEqual(BLOCK_LINK_LABEL_LENGTH + 1);
  });

  it("keeps a block of exactly the limit whole", () => {
    const text = "a".repeat(BLOCK_LINK_LABEL_LENGTH);
    expect(blockLinkLabel(makeBlock("paragraph", { html: text }))).toBe(text);
  });

  it("does not split a character made of two code units", () => {
    const label = blockLinkLabel(makeBlock("paragraph", { html: "😀".repeat(80) }));

    expect(Array.from(label)).toHaveLength(BLOCK_LINK_LABEL_LENGTH + 1);
    expect(label).not.toContain("\uFFFD");
  });

  it("puts the lines of a code block on one line", () => {
    expect(blockLinkLabel(makeBlock("code", { code: "const a = 1;\n\nconst b = 2;" }))).toBe(
      "const a = 1; const b = 2;",
    );
  });

  it("is empty for a block with no text", () => {
    expect(blockLinkLabel(makeBlock("paragraph", { html: "<p></p>" }))).toBe("");
    expect(blockLinkLabel(makeBlock("divider", {}))).toBe("");
  });

  it("uses the alt text and caption of an image, and is empty without them", () => {
    expect(blockLinkLabel(makeBlock("image", { url: "x.png", alt: "A cat" }))).toBe("A cat");
    expect(blockLinkLabel(makeBlock("image", { url: "x.png" }))).toBe("");
  });

  it("reads Arabic text", () => {
    expect(blockLinkLabel(makeBlock("paragraph", { html: "<p>مرحباً بالعالم</p>" }))).toBe(
      "مرحباً بالعالم",
    );
  });
});

describe("getReadingOrderBlocks", () => {
  it("puts a toggle's children right after the toggle, in order", () => {
    const toggle = makeBlock("toggle", { html: "T" }, { order: 0 });
    const child2 = makeBlock(
      "paragraph",
      { html: "2" },
      { order: 1, parentBlockId: toggle.id },
    );
    const child1 = makeBlock(
      "paragraph",
      { html: "1" },
      { order: 0, parentBlockId: toggle.id },
    );
    const after = makeBlock("paragraph", { html: "after" }, { order: 1 });
    const blocksById = Object.fromEntries(
      [after, child2, toggle, child1].map((b) => [b.id, b]),
    );

    expect(getReadingOrderBlocks(blocksById, "page-1").map((b) => b.id)).toEqual([
      toggle.id,
      child1.id,
      child2.id,
      after.id,
    ]);
  });

  it("leaves out the blocks of other pages", () => {
    const mine = makeBlock("paragraph", { html: "a" }, { pageId: "page-1" });
    const theirs = makeBlock("paragraph", { html: "b" }, { pageId: "page-2" });
    const blocksById = { [mine.id]: mine, [theirs.id]: theirs };

    expect(getReadingOrderBlocks(blocksById, "page-1")).toEqual([mine]);
  });
});

describe("extractBlockLinkTargetsFromHtml", () => {
  it("lists the page and block of each chip that points at a block", () => {
    const html =
      '<p><span data-page-link="" data-page-id="p1" data-target-block="b1" data-heading="Intro">A</span> and ' +
      '<span data-target-block="b2" data-page-id="p2" data-page-link="">B</span></p>';

    expect(extractBlockLinkTargetsFromHtml(html)).toEqual([
      { pageId: "p1", blockId: "b1" },
      { pageId: "p2", blockId: "b2" },
    ]);
  });

  it("skips a link to a whole page and text with no chips", () => {
    expect(
      extractBlockLinkTargetsFromHtml('<span data-page-link="" data-page-id="p1">A</span>'),
    ).toEqual([]);
    expect(extractBlockLinkTargetsFromHtml("<p>plain</p>")).toEqual([]);
  });

  it("is not fooled by a > inside a quoted value", () => {
    const html =
      '<span data-page-link="" data-heading="a > b" data-page-id="p1" data-target-block="b1">x</span>';

    expect(extractBlockLinkTargetsFromHtml(html)).toEqual([{ pageId: "p1", blockId: "b1" }]);
  });
});
