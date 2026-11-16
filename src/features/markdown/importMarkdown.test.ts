import { describe, expect, it } from "vitest";

import {
  extractTitleFromMarkdown,
  extractWikilinkTitles,
  markdownToBlocks,
} from "@/features/markdown/importMarkdown";
import { makeBlock } from "@/test/fixtures";

const noResolve = () => null;

describe("extractWikilinkTitles", () => {
  it("finds every distinct [[title]] in a document", () => {
    const md = "See [[Getting Started]] and also [[Roadmap]].";
    expect(extractWikilinkTitles(md)).toEqual(["Getting Started", "Roadmap"]);
  });

  it("deduplicates repeated mentions of the same title", () => {
    const md = "[[Notes]] and again [[Notes]].";
    expect(extractWikilinkTitles(md)).toEqual(["Notes"]);
  });

  it("counts [[Page#Heading]] as a mention of the page", () => {
    const md = "See [[Notes#Intro]] and [[Notes]].";
    expect(extractWikilinkTitles(md)).toEqual(["Notes"]);
  });

  it("counts [[Page^blockId]] as a mention of the page", () => {
    const md = "See [[Notes^block-1]] and [[C^2 notes^block-2]].";
    expect(extractWikilinkTitles(md)).toEqual(["Notes", "C^2 notes"]);
  });

  it("returns an empty array when there are no wikilinks", () => {
    expect(extractWikilinkTitles("Just plain text.")).toEqual([]);
  });
});

describe("extractTitleFromMarkdown", () => {
  it("uses a leading H1 as the title", () => {
    expect(extractTitleFromMarkdown("# My Page\n\nSome content.")).toBe("My Page");
  });

  it("returns null when the document doesn't start with an H1", () => {
    expect(extractTitleFromMarkdown("Just a paragraph, no heading.")).toBeNull();
  });

  it("returns null when the first heading isn't a top-level H1", () => {
    expect(extractTitleFromMarkdown("## Not a title\n\nContent.")).toBeNull();
  });
});

describe("markdownToBlocks", () => {
  it("excludes a leading H1 from the blocks (it becomes the page title instead)", () => {
    const blocks = markdownToBlocks("# Title\n\nBody text.", noResolve);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toEqual({ type: "paragraph", content: { html: "Body text." } });
  });

  it("maps heading depths 1–3 directly and folds deeper headings into heading3", () => {
    const blocks = markdownToBlocks("## Two\n\n#### Four", noResolve);
    expect(blocks.map((b) => b.type)).toEqual(["heading2", "heading3"]);
  });

  it("converts bold, italic, code, and strikethrough marks", () => {
    const blocks = markdownToBlocks("**bold** *italic* `code` ~~gone~~", noResolve);
    expect(blocks[0].content.html).toBe(
      "<strong>bold</strong> <em>italic</em> <code>code</code> <s>gone</s>",
    );
  });

  it("converts a bullet list", () => {
    const blocks = markdownToBlocks("- one\n- two", noResolve);
    expect(blocks).toEqual([
      { type: "bulletList", content: { html: "one" } },
      { type: "bulletList", content: { html: "two" } },
    ]);
  });

  it("converts an ordered list to numberedList blocks", () => {
    const blocks = markdownToBlocks("1. first\n2. second", noResolve);
    expect(blocks.map((b) => b.type)).toEqual(["numberedList", "numberedList"]);
  });

  it("converts a task list into checklist blocks with the checked state", () => {
    const blocks = markdownToBlocks("- [ ] todo\n- [x] done", noResolve);
    expect(blocks).toEqual([
      { type: "checklist", content: { html: "todo", checked: false } },
      { type: "checklist", content: { html: "done", checked: true } },
    ]);
  });

  it("converts a blockquote to a quote block", () => {
    const blocks = markdownToBlocks("> a quote", noResolve);
    expect(blocks).toEqual([{ type: "quote", content: { html: "a quote" } }]);
  });

  it("converts a fenced code block with its language", () => {
    const blocks = markdownToBlocks("```ts\nconst x = 1;\n```", noResolve);
    expect(blocks).toEqual([
      { type: "code", content: { code: "const x = 1;", language: "ts" } },
    ]);
  });

  it("converts a horizontal rule to a divider", () => {
    expect(markdownToBlocks("---", noResolve)).toEqual([{ type: "divider", content: {} }]);
  });

  it("converts a standalone image paragraph into an image block", () => {
    const blocks = markdownToBlocks("![a cat](https://example.com/cat.png)", noResolve);
    expect(blocks).toEqual([
      { type: "image", content: { url: "https://example.com/cat.png", alt: "a cat" } },
    ]);
  });

  it("converts a table into rows of plain-text cells", () => {
    const md = "| Name | Status |\n| --- | --- |\n| Alice | Done |";
    const blocks = markdownToBlocks(md, noResolve);
    expect(blocks).toEqual([
      {
        type: "table",
        content: {
          rows: [
            ["Name", "Status"],
            ["Alice", "Done"],
          ],
        },
      },
    ]);
  });

  it("drops the URL from a hyperlink but keeps its label text", () => {
    const blocks = markdownToBlocks("See [the docs](https://example.com) for more.", noResolve);
    expect(blocks[0].content.html).toBe("See the docs for more.");
  });

  it("resolves a [[wikilink]] to a real chip when resolveTitle finds a match", () => {
    const resolve = (title: string) => (title === "Getting Started" ? "page-123" : null);
    const blocks = markdownToBlocks("See [[Getting Started]] for more.", resolve);
    expect(blocks[0].content.html).toBe(
      'See <span data-page-link="" data-page-id="page-123" class="page-link-chip">↗ Getting Started</span> for more.',
    );
  });

  it("turns [[Page#Heading]] into a link to the page", () => {
    const resolve = (title: string) => (title === "Getting Started" ? "page-123" : null);
    const blocks = markdownToBlocks("See [[Getting Started#Install]] now.", resolve);
    expect(blocks[0].content.html).toBe(
      'See <span data-page-link="" data-page-id="page-123" class="page-link-chip">↗ Getting Started</span> now.',
    );
  });

  describe("[[Page^blockId]]", () => {
    const resolveTitle = (title: string) => (title === "Shopping" ? "page-9" : null);
    const milk = makeBlock(
      "paragraph",
      { html: "<p>Buy milk</p>" },
      { id: "block-5", pageId: "page-9" },
    );
    const resolveBlock = (pageId: string, blockId: string) =>
      pageId === milk.pageId && blockId === milk.id ? milk : null;

    it("restores the chip, with the block's first words, when the block exists", () => {
      const blocks = markdownToBlocks("See [[Shopping^block-5]].", resolveTitle, resolveBlock);

      expect(blocks[0].content.html).toBe(
        'See <span data-page-link="" data-page-id="page-9" data-target-block="block-5" data-heading="Buy milk" data-block-link="" class="page-link-chip">↗ Shopping › Buy milk</span>.',
      );
    });

    it("becomes a link to the page when the block is gone", () => {
      const blocks = markdownToBlocks(
        "See [[Shopping^block-404]].",
        resolveTitle,
        resolveBlock,
      );

      expect(blocks[0].content.html).toBe(
        'See <span data-page-link="" data-page-id="page-9" class="page-link-chip">↗ Shopping</span>.',
      );
    });

    it("becomes a link to the page when the block has no text to show", () => {
      const divider = makeBlock("divider", {}, { id: "block-6", pageId: "page-9" });
      const blocks = markdownToBlocks("[[Shopping^block-6]]", resolveTitle, () => divider);

      expect(blocks[0].content.html).not.toContain("data-target-block");
      expect(blocks[0].content.html).toContain("↗ Shopping</span>");
    });

    it("becomes a link to the page when no block resolver is given", () => {
      const blocks = markdownToBlocks("[[Shopping^block-5]]", resolveTitle);

      expect(blocks[0].content.html).toBe(
        '<span data-page-link="" data-page-id="page-9" class="page-link-chip">↗ Shopping</span>',
      );
    });

    it("leaves the text alone when the page is not found", () => {
      const blocks = markdownToBlocks("[[Nowhere^block-5]]", resolveTitle, resolveBlock);

      expect(blocks[0].content.html).toBe("[[Nowhere^block-5]]");
    });

    it("prefers a page whose own title contains a ^", () => {
      const resolve = (title: string) => (title === "C^2 notes" ? "page-3" : null);
      const blocks = markdownToBlocks("[[C^2 notes]]", resolve, resolveBlock);

      expect(blocks[0].content.html).toContain('data-page-id="page-3"');
      expect(blocks[0].content.html).not.toContain("data-target-block");
    });
  });

  it("prefers a page whose own title contains a #", () => {
    const resolve = (title: string) => (title === "C# basics" ? "page-7" : null);
    const blocks = markdownToBlocks("See [[C# basics]].", resolve);
    expect(blocks[0].content.html).toContain('data-page-id="page-7"');
    expect(blocks[0].content.html).toContain("↗ C# basics</span>");
  });

  it("leaves a wikilink as plain [[Title]] text when resolveTitle can't find it", () => {
    const blocks = markdownToBlocks("See [[Nowhere]] for more.", noResolve);
    expect(blocks[0].content.html).toBe("See [[Nowhere]] for more.");
  });

  it("preserves unsupported content as a visible paragraph instead of silently dropping it", () => {
    const blocks = markdownToBlocks(
      "<details><summary>Toggle</summary>Hidden</details>",
      noResolve,
    );
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe("paragraph");
    expect(blocks[0].content.html).toContain("details");
  });

  it("returns an empty array for a blank document", () => {
    expect(markdownToBlocks("", noResolve)).toEqual([]);
  });
});

describe("![[Page]] embeds", () => {
  const resolveTitle = (title: string) => (title === "Welcome to Loom" ? "page-1" : null);

  it("turns a line that is only ![[Title]] into an embed of that page", () => {
    expect(markdownToBlocks("![[Welcome to Loom]]", resolveTitle)).toEqual([
      { type: "pageEmbed", content: { pageId: "page-1" } },
    ]);
  });

  it("embeds the whole page for ![[Title#Heading]], as a heading link links the page", () => {
    expect(markdownToBlocks("![[Welcome to Loom#Intro]]", resolveTitle)).toEqual([
      { type: "pageEmbed", content: { pageId: "page-1" } },
    ]);
  });

  it("keeps an unknown page as text rather than making an empty embed", () => {
    const [block] = markdownToBlocks("![[Nowhere]]", resolveTitle);
    expect(block.type).toBe("paragraph");
  });

  it("keeps ![[Title^id]] as text, because an embed shows a page and not one block", () => {
    const [block] = markdownToBlocks("![[Welcome to Loom^block-5]]", resolveTitle);
    expect(block.type).toBe("paragraph");
  });

  it("leaves an embed written inside a sentence as text", () => {
    const [block] = markdownToBlocks("See ![[Welcome to Loom]] here", resolveTitle);
    expect(block.type).toBe("paragraph");
  });

  it("prefers a page whose title contains # over page + heading", () => {
    const resolve = (title: string) =>
      ({ "C# Notes": "page-csharp", C: "page-c" })[title] ?? null;
    expect(markdownToBlocks("![[C# Notes]]", resolve)).toEqual([
      { type: "pageEmbed", content: { pageId: "page-csharp" } },
    ]);
    expect(markdownToBlocks("![[C#Notes]]", resolve)).toEqual([
      { type: "pageEmbed", content: { pageId: "page-c" } },
    ]);
  });

  it("prefers a page whose title contains ^ over a block target", () => {
    const resolve = (title: string) => (title === "Power^2" ? "page-power" : null);
    expect(markdownToBlocks("![[Power^2]]", resolve)).toEqual([
      { type: "pageEmbed", content: { pageId: "page-power" } },
    ]);
  });

  it("still counts the page among the titles to resolve or create", () => {
    expect(extractWikilinkTitles("![[Welcome to Loom]]")).toEqual(["Welcome to Loom"]);
  });
});
