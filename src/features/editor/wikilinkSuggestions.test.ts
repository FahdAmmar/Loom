import { describe, expect, it } from "vitest";

import {
  findLinkTargetPage,
  suggestBlocks,
  suggestHeadings,
  suggestWikilinkPages,
} from "@/features/editor/wikilinkSuggestions";
import type { OutlineItem } from "@/lib/outline";
import { makeBlock, makePage } from "@/test/fixtures";

const titles = (pages: { title: string }[]) => pages.map((p) => p.title);

describe("suggestWikilinkPages", () => {
  it("matches a substring of the title, ignoring case", () => {
    const pages = [makePage({ title: "Weekly Planner" }), makePage({ title: "Journal" })];
    expect(titles(suggestWikilinkPages(pages, "PLAN"))).toEqual(["Weekly Planner"]);
  });

  it("finds an Arabic title typed without diacritics or with ha for ta marbuta", () => {
    const pages = [makePage({ title: "المَدرَسة" }), makePage({ title: "Journal" })];

    expect(titles(suggestWikilinkPages(pages, "مدرسة"))).toEqual(["المَدرَسة"]);
    expect(titles(suggestWikilinkPages(pages, "مدرسه"))).toEqual(["المَدرَسة"]);
  });

  it("ignores Latin accents on either side", () => {
    const pages = [makePage({ title: "Café Notes" })];
    expect(suggestWikilinkPages(pages, "cafe")).toHaveLength(1);
    expect(suggestWikilinkPages([makePage({ title: "Cafe" })], "Café")).toHaveLength(1);
  });

  it("lists pages in their given order when nothing has been typed yet", () => {
    const pages = [makePage({ title: "B" }), makePage({ title: "A" })];
    expect(titles(suggestWikilinkPages(pages, "  "))).toEqual(["B", "A"]);
  });

  it("stops at the limit", () => {
    const pages = Array.from({ length: 12 }, (_, i) => makePage({ title: `Note ${i}` }));
    expect(suggestWikilinkPages(pages, "note")).toHaveLength(8);
    expect(suggestWikilinkPages(pages, "note", 3)).toHaveLength(3);
  });

  it("returns nothing when no title matches", () => {
    expect(suggestWikilinkPages([makePage({ title: "Journal" })], "zzz")).toEqual([]);
  });

  it("finds a page by one of its aliases", () => {
    const pages = [
      makePage({ title: "JavaScript", aliases: ["JS"] }),
      makePage({ title: "Journal" }),
    ];
    expect(titles(suggestWikilinkPages(pages, "js"))).toEqual(["JavaScript"]);
  });

  it("lists each page that shares an alias", () => {
    const pages = [
      makePage({ title: "Alpha", aliases: ["shared"] }),
      makePage({ title: "Beta", aliases: ["shared"] }),
    ];
    expect(titles(suggestWikilinkPages(pages, "shared"))).toEqual(["Alpha", "Beta"]);
  });
});

function heading(text: string, level: OutlineItem["level"] = 1): OutlineItem {
  return { blockId: `block-${text}`, level, text };
}
const texts = (items: OutlineItem[]) => items.map((item) => item.text);

describe("suggestHeadings", () => {
  const items = [heading("Install"), heading("Café setup", 2), heading("Usage", 2)];

  it("lists every heading in page order when nothing is typed after #", () => {
    expect(texts(suggestHeadings(items, ""))).toEqual(["Install", "Café setup", "Usage"]);
    expect(texts(suggestHeadings(items, "   "))).toHaveLength(3);
  });

  it("matches a part of the text, ignoring case", () => {
    expect(texts(suggestHeadings(items, "INST"))).toEqual(["Install"]);
  });

  it("ignores Latin accents on either side", () => {
    expect(texts(suggestHeadings(items, "cafe"))).toEqual(["Café setup"]);
    expect(texts(suggestHeadings([heading("Cafe")], "Café"))).toHaveLength(1);
  });

  it("finds an Arabic heading typed without diacritics", () => {
    const arabic = [heading("المَدرَسة"), heading("البيت")];
    expect(texts(suggestHeadings(arabic, "مدرسه"))).toEqual(["المَدرَسة"]);
  });

  it("returns nothing when no heading matches", () => {
    expect(suggestHeadings(items, "zzz")).toEqual([]);
  });

  it("stops at the limit", () => {
    expect(suggestHeadings(items, "", 2)).toHaveLength(2);
  });
});

describe("findLinkTargetPage", () => {
  const pages = [
    makePage({ title: "Getting started guide" }),
    makePage({ title: "Getting started", aliases: ["Intro"] }),
  ];

  it("prefers the page whose title equals what was typed", () => {
    expect(findLinkTargetPage(pages, "Getting started")?.title).toBe("Getting started");
  });

  it("matches an alias exactly, ignoring case", () => {
    expect(findLinkTargetPage(pages, "intro")?.title).toBe("Getting started");
  });

  it("falls back to the first page that contains the text", () => {
    expect(findLinkTargetPage(pages, "Getting")?.title).toBe("Getting started guide");
  });

  it("is null when no page matches", () => {
    expect(findLinkTargetPage(pages, "Nothing here")).toBeNull();
  });
});

describe("suggestBlocks", () => {
  const paragraph = (html: string) => makeBlock("paragraph", { html });
  const labels = (blocks: ReturnType<typeof suggestBlocks>) => blocks.map((b) => b.label);

  it("lists every block with text, in the given order, when nothing is typed", () => {
    const blocks = [paragraph("<p>First</p>"), paragraph("<p>Second</p>")];

    expect(labels(suggestBlocks(blocks, ""))).toEqual(["First", "Second"]);
  });

  it("keeps the block id and type for the chip", () => {
    const quote = makeBlock("quote", { html: "To be or not" });

    expect(suggestBlocks([quote], "")).toEqual([
      { blockId: quote.id, label: "To be or not", type: "quote" },
    ]);
  });

  it("filters by what follows ^, ignoring case", () => {
    const blocks = [paragraph("Buy WORDS"), paragraph("Walk the dog"), paragraph("more words")];

    expect(labels(suggestBlocks(blocks, "wor"))).toEqual(["Buy WORDS", "more words"]);
  });

  it("searches the whole text, but shows the first 60 characters", () => {
    const long = paragraph(`${"a".repeat(80)} needle`);

    const [match] = suggestBlocks([long], "needle");

    expect(match.label).toHaveLength(61);
    expect(match.label.endsWith("…")).toBe(true);
  });

  it("skips blocks with no text, such as an empty paragraph or a divider", () => {
    const blocks = [paragraph("<p></p>"), makeBlock("divider", {}), paragraph("Real")];

    expect(labels(suggestBlocks(blocks, ""))).toEqual(["Real"]);
  });

  it("finds Arabic text typed without diacritics", () => {
    expect(labels(suggestBlocks([paragraph("المَدرَسة الكبيرة")], "مدرسه"))).toEqual([
      "المَدرَسة الكبيرة",
    ]);
  });

  it("stops at the limit", () => {
    const blocks = Array.from({ length: 12 }, (_, i) => paragraph(`Item ${i}`));

    expect(suggestBlocks(blocks, "item")).toHaveLength(8);
    expect(suggestBlocks(blocks, "item", 3)).toHaveLength(3);
  });

  it("finds nothing when nothing matches", () => {
    expect(suggestBlocks([paragraph("Hello")], "zzz")).toEqual([]);
  });
});
