import { describe, expect, it } from "vitest";

import {
  ATOM_CHAR,
  blockFindText,
  blocksInReadingOrder,
  DEFAULT_FIND_OPTIONS,
  findInText,
  findMatches,
  htmlToFindText,
  splitAtRanges,
  type FindOptions,
} from "@/lib/findInPage";
import { makeBlock } from "@/test/fixtures";

function options(overrides: Partial<FindOptions> = {}): FindOptions {
  return { ...DEFAULT_FIND_OPTIONS, ...overrides };
}

function found(text: string, query: string, overrides: Partial<FindOptions> = {}): string[] {
  return findInText(text, query, options(overrides)).map(({ start, end }) =>
    text.slice(start, end),
  );
}

describe("findInText", () => {
  it("finds every occurrence, ignoring case by default", () => {
    expect(found("Cat cat CAT", "cat")).toEqual(["Cat", "cat", "CAT"]);
  });

  it("returns ranges in the original text", () => {
    expect(findInText("a cat", "cat", options())).toEqual([{ start: 2, end: 5 }]);
  });

  it("gives nothing for an empty query or empty text", () => {
    expect(findInText("some text", "", options())).toEqual([]);
    expect(findInText("", "x", options())).toEqual([]);
  });

  it("gives nothing for a query made only of ignorable characters", () => {
    expect(findInText("some text", "َُ", options())).toEqual([]);
  });

  it("does not report overlapping matches twice", () => {
    expect(findInText("aaaa", "aa", options())).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 },
    ]);
  });

  describe("match case", () => {
    it("keeps upper and lower case apart", () => {
      expect(found("Cat cat CAT", "cat", { caseSensitive: true })).toEqual(["cat"]);
    });

    it("still ignores accents and Arabic diacritics", () => {
      expect(found("Café", "Cafe", { caseSensitive: true })).toEqual(["Café"]);
      expect(found("مَدرَسة", "مدرسة", { caseSensitive: true })).toEqual(["مَدرَسة"]);
    });
  });

  describe("whole word", () => {
    it("rejects a match inside a longer word", () => {
      expect(found("cat concatenate cat.", "cat", { wholeWord: true })).toEqual(["cat", "cat"]);
      expect(found("scatter", "cat", { wholeWord: true })).toEqual([]);
    });

    it("treats punctuation, line breaks and the string ends as word edges", () => {
      expect(found("(cat)\ncat", "cat", { wholeWord: true })).toEqual(["cat", "cat"]);
    });

    it("treats digits and underscores as part of a word", () => {
      expect(found("cat2 cat_x cat", "cat", { wholeWord: true })).toEqual(["cat"]);
    });

    it("works for Arabic words", () => {
      expect(found("كتاب كتابة", "كتاب", { wholeWord: true })).toEqual(["كتاب"]);
    });

    it("keeps looking after a rejected hit (overlapping start)", () => {
      expect(found("aaa a", "aa", { wholeWord: true })).toEqual([]);
      expect(found("xaa aa", "aa", { wholeWord: true })).toEqual(["aa"]);
    });

    it("does not check an edge that is punctuation", () => {
      expect(found("a (b) c", "(b)", { wholeWord: true })).toEqual(["(b)"]);
    });

    it("counts an Arabic diacritic that follows the match as part of the word", () => {
      expect(found("كَتَبَ", "كتب", { wholeWord: true })).toEqual(["كَتَبَ"]);
    });

    it("keeps an accent on the last letter inside the match", () => {
      // "cafe" + combining acute: the accent belongs to the word, so this is a whole-word hit.
      expect(found("cafe\u0301", "cafe", { wholeWord: true })).toEqual(["cafe\u0301"]);
    });
  });

  describe("loose matching", () => {
    it("finds Arabic through diacritics, alef forms and ta marbuta", () => {
      expect(found("ذهبت إلى مَدرَسةٌ", "مدرسه")).toEqual(["مَدرَسةٌ"]);
      expect(found("أحمد", "احمد")).toEqual(["أحمد"]);
    });

    it("finds Arabic-Indic digits when typing Latin digits", () => {
      expect(found("سنة ٢٠٢٦", "2026")).toEqual(["٢٠٢٦"]);
    });

    it("finds accented text from unaccented input", () => {
      expect(found("Crème brûlée", "creme brulee")).toEqual(["Crème brûlée"]);
    });
  });
});

describe("htmlToFindText", () => {
  it("strips markup", () => {
    expect(htmlToFindText("<p>Hello <strong>bold</strong> world</p>")).toBe("Hello bold world");
  });

  it("joins paragraphs with a line break", () => {
    expect(htmlToFindText("<p>one</p><p>two</p>")).toBe("one\ntwo");
  });

  it("writes a line break and a wikilink chip as one character each", () => {
    const chip = '<span data-page-link="" data-page-id="p1">↗ Roadmap</span>';
    expect(htmlToFindText(`<p>a<br>b ${chip} c</p>`)).toBe(`a\nb ${ATOM_CHAR} c`);
  });

  it("decodes entities and collapses runs of whitespace", () => {
    expect(htmlToFindText("<p>a &amp; b   c</p>")).toBe("a & b c");
  });

  it("is empty for empty stored text", () => {
    expect(htmlToFindText("")).toBe("");
    expect(htmlToFindText("<p></p>")).toBe("");
  });

  it("does not search the title inside a wikilink chip", () => {
    const chip = '<span data-page-link="" data-page-id="p1">↗ Roadmap</span>';
    expect(found(htmlToFindText(`<p>${chip}</p>`), "roadmap")).toEqual([]);
  });

  it("returns the same text for the same input (cached)", () => {
    const html = "<p>cache me</p>";
    expect(htmlToFindText(html)).toBe(htmlToFindText(html));
  });
});

describe("blockFindText", () => {
  it("reads the text of a block that has rich text", () => {
    expect(blockFindText(makeBlock("paragraph", { html: "<p>Hi</p>" }))).toBe("Hi");
    expect(blockFindText(makeBlock("checklist", { html: "Task", checked: false }))).toBe(
      "Task",
    );
    expect(blockFindText(makeBlock("heading2", { html: "Title" }))).toBe("Title");
  });

  it("reads the source of a code block", () => {
    expect(blockFindText(makeBlock("code", { code: "const a = 1;" }))).toBe("const a = 1;");
  });

  it("skips blocks that are not searched", () => {
    expect(blockFindText(makeBlock("divider", {}))).toBeNull();
    expect(blockFindText(makeBlock("image", { url: "x.png" }))).toBeNull();
  });
});

describe("blocksInReadingOrder", () => {
  it("puts each block's children right after it, in order", () => {
    const toggle = makeBlock("toggle", { html: "Toggle" }, { id: "t", order: 1 });
    const blocks = [
      makeBlock("paragraph", { html: "last" }, { id: "c", order: 2 }),
      makeBlock("paragraph", { html: "child 2" }, { id: "t2", order: 1, parentBlockId: "t" }),
      toggle,
      makeBlock("paragraph", { html: "first" }, { id: "a", order: 0 }),
      makeBlock("paragraph", { html: "child 1" }, { id: "t1", order: 0, parentBlockId: "t" }),
    ];
    const byId = Object.fromEntries(blocks.map((block) => [block.id, block]));
    expect(blocksInReadingOrder(byId, "page-1").map((block) => block.id)).toEqual([
      "a",
      "t",
      "t1",
      "t2",
      "c",
    ]);
  });

  it("leaves out blocks of other pages", () => {
    const mine = makeBlock("paragraph", { html: "mine" }, { id: "m", pageId: "page-1" });
    const other = makeBlock("paragraph", { html: "other" }, { id: "o", pageId: "page-2" });
    const result = blocksInReadingOrder({ m: mine, o: other }, "page-1");
    expect(result.map((block) => block.id)).toEqual(["m"]);
  });
});

describe("findMatches", () => {
  const blocks = [
    makeBlock("paragraph", { html: "<p>The cat sat. The cat left.</p>" }, { id: "a" }),
    makeBlock("divider", {}, { id: "skip" }),
    makeBlock("code", { code: "let cat = 1;" }, { id: "b" }),
    makeBlock("quote", { html: "no match here" }, { id: "c" }),
  ];

  it("lists matches in block order with their position inside the block", () => {
    const matches = findMatches(blocks, "cat", options());
    expect(matches).toEqual([
      { blockId: "a", occurrence: 0, start: 4, end: 7 },
      { blockId: "a", occurrence: 1, start: 17, end: 20 },
      { blockId: "b", occurrence: 0, start: 4, end: 7 },
    ]);
  });

  it("is empty for an empty query", () => {
    expect(findMatches(blocks, "", options())).toEqual([]);
  });

  it("finds a match that sits after a wikilink chip, in the same offsets as the editor", () => {
    const chip = '<span data-page-link="" data-page-id="p1">↗ Roadmap</span>';
    const block = makeBlock("paragraph", { html: `<p>${chip} cat</p>` }, { id: "x" });
    expect(findMatches([block], "cat", options())).toEqual([
      { blockId: "x", occurrence: 0, start: 2, end: 5 },
    ]);
  });

  it("applies the options", () => {
    expect(findMatches(blocks, "CAT", options({ caseSensitive: true }))).toEqual([]);
    expect(findMatches(blocks, "ca", options({ wholeWord: true }))).toEqual([]);
  });
});

describe("splitAtRanges", () => {
  it("returns the whole text as one piece when nothing matched", () => {
    expect(splitAtRanges("abc", [], null)).toEqual([
      { text: "abc", start: 0, isMatch: false, isActive: false },
    ]);
  });

  it("cuts around each match and marks the active one", () => {
    expect(
      splitAtRanges(
        "a cat, a cat",
        [
          { start: 2, end: 5 },
          { start: 9, end: 12 },
        ],
        9,
      ),
    ).toEqual([
      { text: "a ", start: 0, isMatch: false, isActive: false },
      { text: "cat", start: 2, isMatch: true, isActive: false },
      { text: ", a ", start: 5, isMatch: false, isActive: false },
      { text: "cat", start: 9, isMatch: true, isActive: true },
    ]);
  });

  it("handles a match at the very start and the very end", () => {
    const pieces = splitAtRanges(
      "catcat",
      [
        { start: 0, end: 3 },
        { start: 3, end: 6 },
      ],
      null,
    );
    expect(pieces.map((piece) => piece.text)).toEqual(["cat", "cat"]);
    expect(pieces.every((piece) => piece.isMatch)).toBe(true);
  });

  it("never loses or repeats text", () => {
    const text = "one two one two";
    const ranges = findInText(text, "two", { caseSensitive: false, wholeWord: false });
    expect(
      splitAtRanges(text, ranges, null)
        .map((piece) => piece.text)
        .join(""),
    ).toBe(text);
  });

  it("ignores a range that no longer fits the text", () => {
    expect(splitAtRanges("abc", [{ start: 5, end: 8 }], null)).toEqual([
      { text: "abc", start: 0, isMatch: false, isActive: false },
    ]);
  });
});
