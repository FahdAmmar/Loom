import { describe, expect, it } from "vitest";

import { parseHtmlFragment, sanitizeRichText } from "@/lib/html";

describe("sanitizeRichText", () => {
  it("keeps editor marks and wikilink chips", () => {
    const html =
      '<strong>a</strong> <mark data-color="gold">b</mark> <span data-page-link="" data-page-id="p1" class="page-link-chip">c</span>';
    expect(sanitizeRichText(html)).toBe(html);
  });

  it("keeps the attributes of a link to a heading", () => {
    const html =
      '<span data-page-link="" data-page-id="p1" data-target-block="block-1" data-heading="Intro" class="page-link-chip">↗ A › Intro</span>';
    expect(sanitizeRichText(html)).toBe(html);
  });

  it("keeps the mark of a link to a block", () => {
    const html =
      '<span data-page-link="" data-page-id="p1" data-target-block="block-1" data-heading="Buy milk" data-block-link="" class="page-link-chip">↗ A › Buy milk</span>';
    expect(sanitizeRichText(html)).toBe(html);
  });

  it("strips scripts, event handlers and unknown tags", () => {
    const out = sanitizeRichText(
      '<img src=x onerror="alert(1)"><script>alert(1)</script><b onclick="x()">ok</b>',
    );
    expect(out).toBe("<b>ok</b>");
  });
});

describe("sanitizeRichText and the attributes the page looks blocks up by", () => {
  it("drops data-block-id and data-flash, which belong to the blocks of the open page", () => {
    // A page embeds another page's text, and scrolling, flashing and find-in-page use the first
    // element in the document with this id, so a copy in stored text would be found first.
    const html = sanitizeRichText('<p data-block-id="block-1" data-flash="">Text</p>');
    expect(html).toBe("<p>Text</p>");
  });

  it("keeps the attributes of a link chip while dropping them", () => {
    const html = sanitizeRichText(
      '<span data-page-link="" data-page-id="p1" data-target-block="b1" data-block-id="b2" class="page-link-chip">A</span>',
    );
    expect(html).toContain('data-target-block="b1"');
    expect(html).not.toContain("data-block-id");
  });
});

describe("parseHtmlFragment", () => {
  it("does not fire handlers while parsing", () => {
    let fired = false;
    (window as unknown as { xssProbe: () => void }).xssProbe = () => {
      fired = true;
    };
    const body = parseHtmlFragment('<img src="x" onerror="window.xssProbe()">text');
    expect(body.textContent).toBe("text");
    expect(fired).toBe(false);
  });
});
