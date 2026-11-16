import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { BLOCK_QUERY_PARAM, pageLinkPath } from "@/features/editor/nodes/pageLinkNode";
import { createTextExtensions } from "@/features/editor/textExtensions";
import { blockLinkHtml } from "@/lib/blockLink";

let editor: Editor | null = null;

function load(html: string): Editor {
  editor = new Editor({ extensions: createTextExtensions(), content: html });
  return editor;
}

function chipAttrs(e: Editor) {
  let attrs: Record<string, unknown> = {};
  e.state.doc.descendants((node) => {
    if (node.type.name === "pageLink") attrs = node.attrs;
  });
  return attrs;
}

afterEach(() => {
  editor?.destroy();
  editor = null;
});

describe("pageLinkPath", () => {
  it("encodes the page id, so a stored value cannot add a query or another path segment", () => {
    expect(pageLinkPath("x?block=y")).toBe("/w/default/p/x%3Fblock%3Dy");
    expect(pageLinkPath("x/../graph")).toBe("/w/default/p/x%2F..%2Fgraph");
  });

  it("leads to the page alone when no block is given", () => {
    expect(pageLinkPath("page-1")).toBe("/w/default/p/page-1");
    expect(pageLinkPath("page-1", null)).toBe("/w/default/p/page-1");
  });

  it("adds the block as a query parameter, encoded", () => {
    expect(pageLinkPath("page-1", "block-a b")).toBe(
      `/w/default/p/page-1?${BLOCK_QUERY_PARAM}=block-a%20b`,
    );
  });
});

describe("the pageLink node", () => {
  it("round-trips a link to a heading", () => {
    const e = load("<p></p>");
    e.commands.insertPageLink({
      pageId: "page-1",
      title: "Roadmap",
      blockId: "block-9",
      heading: "Q4 goals",
    });

    const html = e.getHTML();
    expect(html).toContain('data-target-block="block-9"');
    expect(html).toContain('data-heading="Q4 goals"');
    expect(html).toContain("↗ Roadmap › Q4 goals");

    const reloaded = load(html);
    expect(chipAttrs(reloaded)).toMatchObject({
      pageId: "page-1",
      title: "Roadmap",
      blockId: "block-9",
      heading: "Q4 goals",
    });
    const chipHtml = /<span.*<\/span>/.exec(html)?.[0] ?? "";
    expect(reloaded.getHTML()).toContain(chipHtml);
  });

  it("writes no block attributes for a link to a whole page", () => {
    const e = load("<p></p>");
    e.commands.insertPageLink({ pageId: "page-1", title: "Roadmap" });

    const html = e.getHTML();
    expect(html).not.toContain("data-target-block");
    expect(html).not.toContain("data-heading");
    expect(html).toContain("↗ Roadmap");
  });

  it("reads a chip stored before heading links existed", () => {
    const e = load(
      '<p><span data-page-link="" data-page-id="page-1" class="page-link-chip">↗ Roadmap</span></p>',
    );

    expect(chipAttrs(e)).toMatchObject({
      pageId: "page-1",
      title: "Roadmap",
      blockId: null,
      heading: null,
    });
  });

  it("keeps a heading that contains quotes and angle brackets", () => {
    const e = load("<p></p>");
    e.commands.insertPageLink({
      pageId: "page-1",
      title: "Roadmap",
      blockId: "block-9",
      heading: 'a > b & "c"',
    });

    const reloaded = load(e.getHTML());
    expect(chipAttrs(reloaded)).toMatchObject({ heading: 'a > b & "c"', title: "Roadmap" });
  });
});

describe("a link to a block", () => {
  it("round-trips with its mark, so Markdown can tell it from a heading link", () => {
    const e = load("<p></p>");
    e.commands.insertPageLink({
      pageId: "page-1",
      title: "Shopping",
      blockId: "block-5",
      heading: "Buy milk",
      blockLink: true,
    });

    const html = e.getHTML();
    expect(html).toContain('data-block-link=""');
    expect(html).toContain("↗ Shopping › Buy milk");

    expect(chipAttrs(load(html))).toMatchObject({
      pageId: "page-1",
      title: "Shopping",
      blockId: "block-5",
      heading: "Buy milk",
      blockLink: true,
    });
  });

  it("is what the Copy link action puts on the clipboard, so a paste keeps every attribute", () => {
    const html = blockLinkHtml({
      pageId: "page-1",
      pageTitle: "Shopping",
      blockId: "block-5",
      label: "Buy milk",
    });

    expect(chipAttrs(load(`<p>${html}</p>`))).toMatchObject({
      pageId: "page-1",
      title: "Shopping",
      blockId: "block-5",
      heading: "Buy milk",
      blockLink: true,
    });
  });

  it("writes no mark for a link to a heading", () => {
    const e = load("<p></p>");
    e.commands.insertPageLink({
      pageId: "page-1",
      title: "Roadmap",
      blockId: "block-9",
      heading: "Q4",
    });

    expect(e.getHTML()).not.toContain("data-block-link");
    expect(chipAttrs(load(e.getHTML()))).toMatchObject({ blockLink: false });
  });
});
