import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  HtmlReplacer,
  normalizeReplacement,
  replaceInBlock,
  replaceInCode,
} from "@/features/editor/replaceInPage";
import { DEFAULT_FIND_OPTIONS, findInText, htmlToFindText } from "@/lib/findInPage";
import { makeBlock } from "@/test/fixtures";

let replacer: HtmlReplacer;
beforeEach(() => {
  replacer = new HtmlReplacer();
});
afterEach(() => replacer.destroy());

/** Replaces every match of `query` in `html`, the way replace-all does for one block. */
function replaceAll(html: string, query: string, replacement: string, caseSensitive = false) {
  const ranges = findInText(htmlToFindText(html), query, {
    ...DEFAULT_FIND_OPTIONS,
    caseSensitive,
  });
  return replacer.replace(html, ranges, replacement);
}

const CHIP =
  '<span data-page-link="" data-page-id="p1" class="page-link-chip">↗ Roadmap</span>';

describe("HtmlReplacer", () => {
  it("replaces text and returns a paragraph", () => {
    expect(replaceAll("<p>one two one</p>", "one", "1")).toBe("<p>1 two 1</p>");
  });

  it("accepts stored text that has no paragraph", () => {
    expect(replaceAll("hello world", "world", "there")).toBe("<p>hello there</p>");
  });

  it("deletes the matches when the replacement is empty", () => {
    expect(replaceAll("<p>a-b-c</p>", "-", "")).toBe("<p>abc</p>");
  });

  it("does nothing when there is no match", () => {
    expect(replaceAll("<p>abc</p>", "zzz", "x")).toBe("<p>abc</p>");
  });

  it("keeps the formatting of the text it replaces", () => {
    expect(replaceAll("<p>a <strong>bold</strong> word</p>", "bold", "heavy")).toBe(
      "<p>a <strong>heavy</strong> word</p>",
    );
  });

  it("keeps a mark when the match is only the start of a marked run", () => {
    expect(replaceAll("<p>a <strong>boldly</strong></p>", "bold", "")).toBe(
      "<p>a <strong>ly</strong></p>",
    );
    expect(replaceAll("<p>a <strong>boldly</strong></p>", "bold", "x")).toBe(
      "<p>a <strong>xly</strong></p>",
    );
  });

  it("replaces a match that crosses a mark boundary", () => {
    const result = replaceAll("<p>Hel<strong>lo</strong> world</p>", "hello", "Bye");
    expect(htmlToFindText(result)).toBe("Bye world");
  });

  it("replaces several matches in different paragraphs of one block", () => {
    expect(replaceAll("<p>cat</p><p>a cat and a cat</p>", "cat", "dog")).toBe(
      "<p>dog</p><p>a dog and a dog</p>",
    );
  });

  it("keeps a wikilink chip and matches that follow it", () => {
    const result = replaceAll(`<p>See ${CHIP} then see</p>`, "see", "look");
    expect(result).toContain('data-page-id="p1"');
    expect(htmlToFindText(result)).toBe(`look ${htmlToFindText(`<p>${CHIP}</p>`)} then look`);
  });

  it("keeps a line break", () => {
    expect(replaceAll("<p>a<br>a</p>", "a", "b")).toBe("<p>b<br>b</p>");
  });

  it("finds Arabic through diacritics and replaces the whole written word", () => {
    expect(replaceAll("<p>مَدرَسةٌ جميلة</p>", "مدرسة", "جامعة")).toBe("<p>جامعة جميلة</p>");
  });

  it("respects match case", () => {
    expect(replaceAll("<p>Cat cat</p>", "cat", "dog", true)).toBe("<p>Cat dog</p>");
  });

  it("writes the replacement as text, never as markup", () => {
    const result = replaceAll("<p>name</p>", "name", '<img src=x onerror="alert(1)"> & "q"');
    expect(result).not.toContain("<img");
    expect(result).toContain("&lt;img");
    expect(htmlToFindText(result)).toBe('<img src=x onerror="alert(1)"> & "q"');
  });

  it("does not touch tag names or attributes that look like the query", () => {
    const html = '<p>a <mark data-color="green">green</mark> strong</p>';
    expect(replaceAll(html, "mark", "X")).toBe(html);
    expect(replaceAll(html, "strong", "X")).toBe(
      '<p>a <mark data-color="green">green</mark> X</p>',
    );
  });

  it("is reusable for many blocks with different content", () => {
    expect(replaceAll("<p>a b</p>", "a", "1")).toBe("<p>1 b</p>");
    expect(replaceAll("<p>c a</p>", "a", "2")).toBe("<p>c 2</p>");
    expect(replaceAll("<p>x</p>", "x", "y")).toBe("<p>y</p>");
  });

  it("skips a range that no longer fits the text", () => {
    expect(replacer.replace("<p>abc</p>", [{ start: 10, end: 12 }], "x")).toBe("<p>abc</p>");
  });
});

describe("replaceInCode", () => {
  it("replaces ranges of the source from the end, keeping earlier ranges valid", () => {
    const code = "let a = a + a;";
    const ranges = findInText(code, "a", { caseSensitive: true, wholeWord: true });
    expect(replaceInCode(code, ranges, "total")).toBe("let total = total + total;");
  });

  it("works with a longer or empty replacement", () => {
    expect(
      replaceInCode(
        "x-y-z",
        [
          { start: 1, end: 2 },
          { start: 3, end: 4 },
        ],
        "",
      ),
    ).toBe("xyz");
  });

  it("does not interpret the replacement (no $1 or $& patterns)", () => {
    expect(replaceInCode("abc", [{ start: 1, end: 2 }], "$&$1")).toBe("a$&$1c");
  });
});

describe("replaceInBlock", () => {
  it("rewrites the html of a text block and keeps its other content", () => {
    const block = makeBlock("checklist", {
      html: "<p>pay rent</p>",
      checked: true,
      due: "2026-12-01",
    });
    expect(replaceInBlock(block, [{ start: 4, end: 8 }], "bills", replacer)).toEqual({
      html: "<p>pay bills</p>",
      checked: true,
      due: "2026-12-01",
    });
  });

  it("rewrites the source of a code block and keeps its language", () => {
    const block = makeBlock("code", { code: "let a = 1", language: "javascript" });
    expect(replaceInBlock(block, [{ start: 4, end: 5 }], "b", replacer)).toEqual({
      code: "let b = 1",
      language: "javascript",
    });
  });

  it("returns null for a block find-in-page does not edit", () => {
    const block = makeBlock("divider", {});
    expect(replaceInBlock(block, [{ start: 0, end: 1 }], "x", replacer)).toBeNull();
  });

  it("does not change the content it was given", () => {
    const block = makeBlock("paragraph", { html: "<p>abc</p>" });
    replaceInBlock(block, [{ start: 0, end: 1 }], "x", replacer);
    expect(block.content).toEqual({ html: "<p>abc</p>" });
  });
});

describe("normalizeReplacement", () => {
  it("turns line breaks into spaces", () => {
    expect(normalizeReplacement("a\nb\r\nc")).toBe("a b c");
  });

  it("leaves other text alone", () => {
    expect(normalizeReplacement("  keep  ")).toBe("  keep  ");
  });
});
