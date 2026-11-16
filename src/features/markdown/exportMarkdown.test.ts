import { describe, expect, it } from "vitest";

import { createEmbedTargetLabeler, pageToMarkdown } from "@/features/markdown/exportMarkdown";
import { inlineHtmlToMarkdown } from "@/lib/blocks";
import { makeBlock } from "@/test/fixtures";

describe("inlineHtmlToMarkdown", () => {
  it("converts bold and italic marks", () => {
    expect(inlineHtmlToMarkdown("<strong>bold</strong> and <em>italic</em>")).toBe(
      "**bold** and *italic*",
    );
  });

  it("converts nested marks (bold and italic together)", () => {
    expect(inlineHtmlToMarkdown("<strong><em>both</em></strong>")).toBe("***both***");
  });

  it("converts inline code and strikethrough", () => {
    expect(inlineHtmlToMarkdown("<code>const x</code> <s>old</s>")).toBe("`const x` ~~old~~");
  });

  it("converts a wikilink chip to Obsidian-style plain text, dropping the ↗ label prefix", () => {
    const html = '<span data-page-link="" data-page-id="page-1">↗ Getting Started</span>';
    expect(inlineHtmlToMarkdown(html)).toBe("[[Getting Started]]");
  });

  it("writes a link to a heading as [[Page#Heading]]", () => {
    const html =
      '<span data-page-link="" data-page-id="page-1" data-target-block="block-1" data-heading="Install">↗ Getting Started › Install</span>';
    expect(inlineHtmlToMarkdown(html)).toBe("[[Getting Started#Install]]");
  });

  it("drops brackets from a heading so the wikilink stays well formed", () => {
    const html =
      '<span data-page-link="" data-page-id="page-1" data-target-block="block-1" data-heading="a [b] c">↗ Notes › a [b] c</span>';
    expect(inlineHtmlToMarkdown(html)).toBe("[[Notes#a b c]]");
  });

  it("writes a link to a block as [[Page^blockId]], not with its first words", () => {
    const html =
      '<span data-page-link="" data-page-id="page-1" data-target-block="block-7" data-heading="Buy milk and eggs" data-block-link="">↗ Shopping › Buy milk and eggs</span>';
    expect(inlineHtmlToMarkdown(html)).toBe("[[Shopping^block-7]]");
  });

  it("writes a block link without its block id as a page link", () => {
    const html =
      '<span data-page-link="" data-page-id="page-1" data-heading="Buy milk" data-block-link="">↗ Shopping › Buy milk</span>';
    expect(inlineHtmlToMarkdown(html)).toBe("[[Shopping#Buy milk]]");
  });

  it("passes plain text through unchanged", () => {
    expect(inlineHtmlToMarkdown("just text")).toBe("just text");
  });
});

describe("pageToMarkdown", () => {
  it("renders the title as an H1 followed by a paragraph", () => {
    const blocks = [makeBlock("paragraph", { html: "Hello world" }, { pageId: "page-1" })];
    const markdown = pageToMarkdown("My Page", "page-1", blocks);
    expect(markdown).toBe("# My Page\n\nHello world\n");
  });

  it("renders headings at the right level", () => {
    const blocks = [makeBlock("heading2", { html: "Section" }, { pageId: "page-1" })];
    expect(pageToMarkdown("T", "page-1", blocks)).toContain("## Section");
  });

  it("groups consecutive numbered-list blocks into one numbered list", () => {
    const blocks = [
      makeBlock("numberedList", { html: "First" }, { pageId: "page-1", order: 0 }),
      makeBlock("numberedList", { html: "Second" }, { pageId: "page-1", order: 1 }),
      makeBlock("numberedList", { html: "Third" }, { pageId: "page-1", order: 2 }),
    ];
    const markdown = pageToMarkdown("T", "page-1", blocks);
    expect(markdown).toContain("1. First\n2. Second\n3. Third");
  });

  it("renders a checklist item's checked state", () => {
    const blocks = [
      makeBlock("checklist", { html: "Done", checked: true }, { pageId: "page-1" }),
    ];
    expect(pageToMarkdown("T", "page-1", blocks)).toContain("- [x] Done");
  });

  it("renders a code block with its language tag", () => {
    const blocks = [
      makeBlock("code", { code: "const x = 1;", language: "ts" }, { pageId: "page-1" }),
    ];
    const markdown = pageToMarkdown("T", "page-1", blocks);
    expect(markdown).toContain("```ts\nconst x = 1;\n```");
  });

  it("renders an image with alt text and caption", () => {
    const blocks = [
      makeBlock(
        "image",
        { url: "https://example.com/cat.png", alt: "A cat", caption: "My cat" },
        { pageId: "page-1" },
      ),
    ];
    const markdown = pageToMarkdown("T", "page-1", blocks);
    expect(markdown).toContain("![A cat](https://example.com/cat.png)");
    expect(markdown).toContain("*My cat*");
  });

  it("renders a table with a header separator row", () => {
    const blocks = [
      makeBlock(
        "table",
        {
          rows: [
            ["Name", "Status"],
            ["Alice", "Done"],
          ],
        },
        { pageId: "page-1" },
      ),
    ];
    const markdown = pageToMarkdown("T", "page-1", blocks);
    expect(markdown).toContain("| Name | Status |\n| --- | --- |\n| Alice | Done |");
  });

  it("renders a toggle's children indented inside a <details> block", () => {
    const toggle = makeBlock("toggle", { html: "More info" }, { pageId: "page-1", order: 0 });
    const child = makeBlock(
      "paragraph",
      { html: "Hidden detail" },
      { pageId: "page-1", parentBlockId: toggle.id, order: 0 },
    );
    const markdown = pageToMarkdown("T", "page-1", [toggle, child]);
    expect(markdown).toContain("<summary>More info</summary>");
    expect(markdown).toContain("  Hidden detail");
  });

  it("produces just the title heading for a page with no blocks", () => {
    expect(pageToMarkdown("Empty Page", "page-1", [])).toBe("# Empty Page\n\n\n");
  });
});

describe("math blocks", () => {
  it("export as a $$ fenced equation", () => {
    const block = makeBlock("math", { latex: " E = mc^2 " });
    expect(pageToMarkdown("T", block.pageId, [block])).toContain("$$\nE = mc^2\n$$");
  });

  it("export nothing for an empty equation", () => {
    const block = makeBlock("math", { latex: "  " });
    expect(pageToMarkdown("T", block.pageId, [block])).toBe("# T\n\n\n");
  });
});

describe("table-of-contents blocks", () => {
  const toc = makeBlock("toc", {}, { order: 0 });
  const h1 = makeBlock("heading1", { html: "Intro" }, { order: 1 });
  const h2 = makeBlock("heading2", { html: "Setup *fast*" }, { order: 2 });
  const h3 = makeBlock("heading3", { html: "Install" }, { order: 3 });

  it("are left out of the Markdown file by default", () => {
    const markdown = pageToMarkdown("T", toc.pageId, [toc, h1, h2]);
    expect(markdown).toBe("# T\n\n# Intro\n\n## Setup *fast*\n");
  });

  it("become a nested list of headings when asked (the HTML export)", () => {
    const markdown = pageToMarkdown("T", toc.pageId, [toc, h1, h2, h3], { tocAsList: true });
    expect(markdown).toContain("- Intro\n  - Setup \\*fast\\*\n    - Install\n\n# Intro");
  });

  it("write nothing when the page has no headings", () => {
    expect(pageToMarkdown("T", toc.pageId, [toc], { tocAsList: true })).toBe("# T\n\n\n");
  });
});

describe("page embed blocks", () => {
  const source = { id: "page-source", title: "Welcome to Loom" };
  const intro = makeBlock(
    "heading2",
    { html: "<p>Getting [started]</p>" },
    { pageId: source.id },
  );
  const body = makeBlock("paragraph", { html: "<p>Hello</p>" }, { pageId: source.id });
  const embedTarget = createEmbedTargetLabeler([source], [intro, body]);

  function exportEmbed(content: Record<string, unknown>, options = { embedTarget }) {
    const embed = makeBlock("pageEmbed", content, { pageId: "page-host" });
    return pageToMarkdown("Host", "page-host", [embed], options);
  }

  it("writes the whole page as ![[Title]]", () => {
    expect(exportEmbed({ pageId: source.id })).toBe("# Host\n\n![[Welcome to Loom]]\n");
  });

  it("writes a heading section as ![[Title#Heading]], without brackets inside the link", () => {
    expect(exportEmbed({ pageId: source.id, headingBlockId: intro.id })).toBe(
      "# Host\n\n![[Welcome to Loom#Getting started]]\n",
    );
  });

  it("falls back to the whole page when the heading block is not among the blocks in hand", () => {
    expect(exportEmbed({ pageId: source.id, headingBlockId: "block-elsewhere" })).toContain(
      "![[Welcome to Loom]]",
    );
  });

  it("does not take a heading from a block that is not a heading of that page", () => {
    expect(exportEmbed({ pageId: source.id, headingBlockId: body.id })).toContain(
      "![[Welcome to Loom]]",
    );
  });

  it("leaves a note for a page it does not know, and for an embed with no page", () => {
    expect(exportEmbed({ pageId: "page-gone" })).toContain("_[Embedded page");
    expect(exportEmbed({})).toContain("_[Embedded page");
  });

  it("leaves a note when the caller cannot name pages", () => {
    expect(exportEmbed({ pageId: source.id }, {} as never)).toContain("_[Embedded page");
  });
});
