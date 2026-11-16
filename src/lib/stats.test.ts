import { afterEach, describe, expect, it } from "vitest";

import { countPageWords, countWords, readingMinutes, WORDS_PER_MINUTE } from "@/lib/stats";
import { makeBlock } from "@/test/fixtures";
import type { Block } from "@/types/entities";

describe("countWords", () => {
  it("counts English words and ignores punctuation", () => {
    expect(countWords("Hello, world! This is Loom.", "en")).toBe(5);
  });

  it("counts Arabic words and ignores Arabic punctuation", () => {
    expect(countWords("مرحبا بالعالم", "ar")).toBe(2);
    expect(countWords("مرحبا، بالعالم؟ «نعم»", "ar")).toBe(3);
  });

  it("counts mixed Arabic and Latin text", () => {
    expect(countWords("افتح Loom الآن", "ar")).toBe(3);
    expect(countWords("افتح Loom الآن", "en")).toBe(3);
  });

  it("counts numbers as words", () => {
    expect(countWords("3 apples and 42 pears", "en")).toBe(5);
    expect(countWords("٣ تفاحات", "ar")).toBe(2);
  });

  it("does not count punctuation or symbols on their own", () => {
    expect(countWords("— … ، ؟ !!! ---", "en")).toBe(0);
  });

  it("returns 0 for empty and whitespace-only text", () => {
    expect(countWords("", "en")).toBe(0);
    expect(countWords("  \n\t ", "en")).toBe(0);
  });
});

describe("countWords without Intl.Segmenter", () => {
  const original = Intl.Segmenter;
  afterEach(() => {
    Object.defineProperty(Intl, "Segmenter", {
      value: original,
      configurable: true,
      writable: true,
    });
  });

  it("falls back to splitting on whitespace", () => {
    Object.defineProperty(Intl, "Segmenter", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    expect(countWords("one two  three\nfour", "en")).toBe(4);
    expect(countWords("", "en")).toBe(0);
  });
});

describe("readingMinutes", () => {
  it("rounds up and never drops below one minute", () => {
    expect(readingMinutes(0)).toBe(1);
    expect(readingMinutes(1)).toBe(1);
    expect(readingMinutes(WORDS_PER_MINUTE)).toBe(1);
    expect(readingMinutes(WORDS_PER_MINUTE + 1)).toBe(2);
    expect(readingMinutes(WORDS_PER_MINUTE * 5)).toBe(5);
  });
});

describe("countPageWords", () => {
  function byId(blocks: Block[]): Record<string, Block> {
    return Object.fromEntries(blocks.map((block) => [block.id, block]));
  }

  it("sums the words of the page's text blocks, including nested ones", () => {
    const toggle = makeBlock("toggle", { html: "<p>Title here</p>" });
    const child = makeBlock(
      "paragraph",
      { html: "<p>nested <strong>bold</strong> text</p>" },
      { parentBlockId: toggle.id },
    );
    const heading = makeBlock("heading1", { html: "Two words" });
    expect(countPageWords(byId([toggle, child, heading]), "page-1", "en")).toBe(7);
  });

  it("counts table cells and the alt text and caption of images", () => {
    const table = makeBlock("table", {
      rows: [
        ["a b", "c"],
        ["d", "e f g"],
      ],
    });
    const image = makeBlock("image", { alt: "x", caption: "a caption" });
    expect(countPageWords(byId([table, image]), "page-1", "en")).toBe(7 + 3);
  });

  it("leaves out code and math, which are source text", () => {
    const code = makeBlock("code", { code: "const a = 1;" });
    const math = makeBlock("math", { latex: "\\frac{a}{b}" });
    const text = makeBlock("paragraph", { html: "one two" });
    expect(countPageWords(byId([code, math, text]), "page-1", "en")).toBe(2);
  });

  it("ignores blocks of other pages and returns 0 for none", () => {
    const other = makeBlock("paragraph", { html: "one two" }, { pageId: "page-2" });
    expect(countPageWords(byId([other]), "page-1", "en")).toBe(0);
    expect(countPageWords({}, "page-1", "en")).toBe(0);
  });
});
