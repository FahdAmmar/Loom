import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { docFindText, findRangesToDocRanges } from "@/features/editor/findTextOffsets";
import { createTextExtensions } from "@/features/editor/textExtensions";
import { ATOM_CHAR, findInText, htmlToFindText } from "@/lib/findInPage";

let editor: Editor | null = null;

function makeEditor(html: string): Editor {
  editor = new Editor({ extensions: createTextExtensions(), content: html });
  return editor;
}

afterEach(() => editor?.destroy());

const CHIP =
  '<span data-page-link="" data-page-id="p1" class="page-link-chip">↗ Roadmap</span>';

// Every shape of stored text the editor writes or reads: plain, marked, several paragraphs,
// line breaks, odd whitespace, the wikilink chip, Arabic, emoji, HTML entities.
const SAMPLES: Record<string, string> = {
  "plain text without a paragraph": "Hello world",
  "one paragraph": "<p>Hello world</p>",
  "marks inside a word": "<p>Hel<strong>lo</strong> <em>wor</em>ld</p>",
  "two paragraphs": "<p>one</p><p>two</p>",
  "an empty paragraph": "<p></p>",
  "an empty paragraph between two": "<p>a</p><p></p><p>b</p>",
  "a line break": "<p>a<br>b</p>",
  "a leading line break": "<p><br>start</p>",
  "a trailing line break": "<p>end<br></p>",
  "repeated spaces": "<p>a   b</p>",
  "leading and trailing spaces": "<p>  padded  </p>",
  "a space before a mark": "<p>a <strong>b</strong></p>",
  "a space after a line break": "<p>a<br> b</p>",
  "a tab and a newline in the source": "<p>a\tb\nc</p>",
  "a non-breaking space": "<p>a&nbsp;b</p>",
  entities: "<p>a &amp; b &lt; c &gt; d</p>",
  "a wikilink chip": `<p>See ${CHIP} now</p>`,
  "a chip at the start": `<p>${CHIP} first</p>`,
  "a chip at the end": `<p>last ${CHIP}</p>`,
  "two chips side by side": `<p>${CHIP}${CHIP}</p>`,
  "Arabic with diacritics": "<p>مَدرَسةٌ جميلة</p>",
  "an emoji": "<p>smile 😀 here</p>",
  "a highlight mark": '<p>a <mark data-color="green">b</mark> c</p>',
  "an unknown element": "<div>text in a div</div>",
  "whitespace between paragraphs": "<p>a</p>\n  <p>b</p>",
};

describe("docFindText agrees with htmlToFindText", () => {
  for (const [name, html] of Object.entries(SAMPLES)) {
    it(`for ${name}`, () => {
      const live = docFindText(makeEditor(html).state.doc);
      expect(htmlToFindText(html)).toBe(live);
    });
  }
});

describe("findRangesToDocRanges", () => {
  function textAt(e: Editor, range: { from: number; to: number } | null) {
    if (!range) throw new Error("expected a range");
    return e.state.doc.textBetween(range.from, range.to, "\n", ATOM_CHAR);
  }

  it("maps a match in one paragraph to the editor positions of that text", () => {
    const e = makeEditor("<p>Hello world</p>");
    const [range] = findRangesToDocRanges(
      e.state.doc,
      findInText("Hello world", "world", opts()),
    );
    expect(range).toEqual({ from: 7, to: 12 });
    expect(textAt(e, range)).toBe("world");
  });

  it("counts the second paragraph's positions, not the gap between paragraphs", () => {
    const html = "<p>one</p><p>two</p>";
    const e = makeEditor(html);
    const found = findInText(htmlToFindText(html), "two", opts());
    expect(textAt(e, findRangesToDocRanges(e.state.doc, found)[0])).toBe("two");
  });

  it("lands after a wikilink chip, which takes one position", () => {
    const html = `<p>See ${CHIP} now</p>`;
    const e = makeEditor(html);
    const found = findInText(htmlToFindText(html), "now", opts());
    expect(textAt(e, findRangesToDocRanges(e.state.doc, found)[0])).toBe("now");
  });

  it("lands after a line break", () => {
    const html = "<p>a<br>needle</p>";
    const e = makeEditor(html);
    const found = findInText(htmlToFindText(html), "needle", opts());
    expect(textAt(e, findRangesToDocRanges(e.state.doc, found)[0])).toBe("needle");
  });

  it("spans marks that split the text", () => {
    const html = "<p>Hel<strong>lo</strong> wor<em>ld</em></p>";
    const e = makeEditor(html);
    const found = findInText(htmlToFindText(html), "Hello world", opts());
    expect(textAt(e, findRangesToDocRanges(e.state.doc, found)[0])).toBe("Hello world");
  });

  it("lands right in Arabic text matched through its diacritics, keeping the ones that follow", () => {
    const html = "<p>في مَدرَسةِ اليوم</p>";
    const e = makeEditor(html);
    const found = findInText(htmlToFindText(html), "مدرسة", opts());
    expect(textAt(e, findRangesToDocRanges(e.state.doc, found)[0])).toBe("مَدرَسةِ");
  });

  it("returns null, in place, for a range that no longer fits", () => {
    const e = makeEditor("<p>short</p>");
    const ranges = findRangesToDocRanges(e.state.doc, [
      { start: 0, end: 5 },
      { start: 3, end: 40 },
      { start: 2, end: 2 },
    ]);
    expect(ranges[0]).toEqual({ from: 1, to: 6 });
    expect(ranges[1]).toBeNull();
    expect(ranges[2]).toBeNull();
  });
});

function opts() {
  return { caseSensitive: false, wholeWord: false };
}
