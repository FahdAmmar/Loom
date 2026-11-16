import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { createTextExtensions } from "@/features/editor/textExtensions";
import { toStaticBlockHtml } from "@/lib/staticBlockHtml";

describe("toStaticBlockHtml", () => {
  it("keeps stored paragraphs and their marks", () => {
    expect(toStaticBlockHtml("<p>Hello <strong>world</strong></p>")).toBe(
      "<p>Hello <strong>world</strong></p>",
    );
  });

  it("wraps bare inline text in a paragraph, like the editor does", () => {
    expect(toStaticBlockHtml("Hello <em>world</em>")).toBe("<p>Hello <em>world</em></p>");
  });

  it("keeps several paragraphs", () => {
    expect(toStaticBlockHtml("<p>one</p><p>two</p>")).toBe("<p>one</p><p>two</p>");
  });

  it("drops whitespace between paragraphs, which would show as a blank line", () => {
    expect(toStaticBlockHtml("<p>one</p>\n  <p>two</p>")).toBe("<p>one</p><p>two</p>");
  });

  it("gives an empty block the height of one line", () => {
    expect(toStaticBlockHtml("")).toBe("<p><br></p>");
    expect(toStaticBlockHtml("   ")).toBe("<p><br></p>");
    expect(toStaticBlockHtml("<p></p>")).toBe("<p><br></p>");
  });

  it("keeps the empty line after a trailing line break", () => {
    expect(toStaticBlockHtml("<p>end<br></p>")).toBe("<p>end<br><br></p>");
    // A paragraph that is only a line break is two lines, not an empty paragraph.
    expect(toStaticBlockHtml("<p><br></p>")).toBe("<p><br><br></p>");
  });

  it("keeps a wikilink chip with the attributes that make it clickable", () => {
    const chip =
      '<span data-page-link="" data-page-id="p1" class="page-link-chip">↗ Roadmap</span>';
    expect(toStaticBlockHtml(`<p>See ${chip}</p>`)).toBe(`<p>See ${chip}</p>`);
  });

  describe("security: stored text can come from a restored backup", () => {
    it("removes scripts, event handlers and unknown elements", () => {
      const html = toStaticBlockHtml(
        '<p onclick="steal()">hi<script>alert(1)</script><img src=x onerror="steal()"></p>',
      );
      expect(html).not.toMatch(/script|onclick|onerror|<img/i);
      expect(html).toContain("hi");
    });

    it("removes links and their javascript: targets", () => {
      expect(toStaticBlockHtml('<p><a href="javascript:steal()">click</a></p>')).toBe(
        "<p>click</p>",
      );
    });
  });
});

// The point of the static text is to take the same space as the live editor. Compare its
// structure with the DOM a real editor draws for the same stored text: same elements in the same
// order, so the same lines. Attributes are stripped (the editor adds its own) and whitespace is
// collapsed, which is what the editor's parser does with it.
describe("toStaticBlockHtml agrees with the editor's own DOM", () => {
  let editor: Editor | null = null;
  afterEach(() => editor?.destroy());

  const CHIP =
    '<span data-page-link="" data-page-id="p1" class="page-link-chip">↗ Roadmap</span>';

  const SAMPLES: Record<string, string> = {
    "bare text": "Hello world",
    "one paragraph": "<p>Hello world</p>",
    "marks inside a word": "<p>Hel<strong>lo</strong> <em>wor</em>ld</p>",
    "two paragraphs": "<p>one</p><p>two</p>",
    "an empty paragraph": "<p></p>",
    "an empty paragraph between two": "<p>a</p><p></p><p>b</p>",
    "a line break": "<p>a<br>b</p>",
    "a leading line break": "<p><br>start</p>",
    "a trailing line break": "<p>end<br></p>",
    "only a line break": "<p><br></p>",
    "repeated spaces": "<p>a   b</p>",
    "a wikilink chip": `<p>See ${CHIP} now</p>`,
    "two chips side by side": `<p>${CHIP}${CHIP}</p>`,
    "Arabic with diacritics": "<p>مَدرَسةٌ جميلة</p>",
    "a highlight mark": '<p>a <mark data-color="green">b</mark> c</p>',
    "whitespace between paragraphs": "<p>a</p>\n  <p>b</p>",
  };

  function skeleton(html: string): string {
    return html
      .replace(/<(\w+)\s[^>]*>/g, "<$1>")
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * What ProseMirror draws around inline chips for the sake of the caret: a zero-size
   * `<img class="ProseMirror-separator">`, and a `<br>` at the end of a line that already has
   * content (it adds no line). They change no layout, so they are left out of the comparison.
   */
  function withoutCaretHacks(editorHtml: string): string {
    return editorHtml
      .replace(/<img[^>]*>/g, "")
      .replace(/(<\/\w+>)<br class="ProseMirror-trailingBreak"><\/p>/g, "$1</p>");
  }

  for (const [name, html] of Object.entries(SAMPLES)) {
    it(`for ${name}`, () => {
      editor = new Editor({ extensions: createTextExtensions(), content: html });
      expect(skeleton(toStaticBlockHtml(html))).toBe(
        skeleton(withoutCaretHacks(editor.view.dom.innerHTML)),
      );
    });
  }
});
