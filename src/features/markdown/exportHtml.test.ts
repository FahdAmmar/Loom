import { describe, expect, it } from "vitest";

import { markdownToHtmlDocument, markdownToSafeHtml } from "@/features/markdown/exportHtml";

describe("markdownToSafeHtml", () => {
  it("renders markdown to markup", () => {
    const html = markdownToSafeHtml("# Plan\n\n**bold** text");
    expect(html).toContain("<h1>Plan</h1>");
    expect(html).toContain("<strong>bold</strong>");
  });

  it("removes scripts, event handlers and javascript: links", () => {
    const html = markdownToSafeHtml(
      '<script>alert(1)</script><img src=x onerror="alert(2)">\n\n[link](javascript:alert(3))\n\nok',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("ok");
  });

  it("opens web links on their own, without handing the app over to the page", () => {
    const html = markdownToSafeHtml("[docs](https://example.com/a)");
    expect(html).toContain('href="https://example.com/a"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("drops links that are not web or mail addresses", () => {
    const html = markdownToSafeHtml("[a](relative/page) [b](tel:123) [c](ftp://host/file)");
    expect(html).not.toContain("href=");
  });

  it("leaves the document export's links as they were", () => {
    const html = markdownToHtmlDocument("t", "[docs](https://example.com)", { dir: "ltr" });
    expect(html).not.toContain("target=");
  });

  it("removes style blocks and style attributes, which could restyle the app", () => {
    const html = markdownToSafeHtml(
      '<style>body{display:none}</style><p style="position:fixed">text</p>',
    );
    expect(html).not.toContain("<style");
    expect(html).not.toContain("style=");
    expect(html).toContain("text");
  });
});

describe("markdownToHtmlDocument", () => {
  it("renders markdown into a complete document with direction and language", () => {
    const html = markdownToHtmlDocument("Plan", "# Plan\n\n**bold** text", { dir: "rtl" });
    expect(html).toContain('<html lang="ar" dir="rtl">');
    expect(html).toContain("<h1>Plan</h1>");
    expect(html).toContain("<strong>bold</strong>");
  });

  it("escapes the title", () => {
    const html = markdownToHtmlDocument("<b>x</b>", "text", { dir: "ltr" });
    expect(html).toContain("<title>&lt;b&gt;x&lt;/b&gt;</title>");
  });

  it("strips scripts and event handlers from page content", () => {
    const html = markdownToHtmlDocument(
      "t",
      '<script>alert(1)</script><img src=x onerror="alert(2)">\n\nok',
      { dir: "ltr" },
    );
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("onerror");
    expect(html).toContain("ok");
  });
});
