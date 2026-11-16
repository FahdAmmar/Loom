import { describe, expect, it } from "vitest";

import {
  getEmbedBlocker,
  getEmbeddedBlocks,
  getEmbeddedNesting,
  getLinkedPageIds,
  MAX_EMBED_DEPTH,
  readPageEmbedContent,
} from "@/lib/embeds";
import { makeBlock } from "@/test/fixtures";
import type { Block } from "@/types/entities";

const PAGE = "page-source";

function text(type: Block["type"], order: number, extra: Partial<Block> = {}): Block {
  return makeBlock(
    type,
    { html: `<p>${type} ${order}</p>` },
    { pageId: PAGE, order, ...extra },
  );
}

function byId(blocks: Block[]): Record<string, Block> {
  return Object.fromEntries(blocks.map((block) => [block.id, block]));
}

const ids = (blocks: Block[] | null) => blocks?.map((block) => block.id);

describe("readPageEmbedContent", () => {
  it("reads the page and the optional heading", () => {
    expect(readPageEmbedContent({ pageId: "p1" })).toEqual({ pageId: "p1" });
    expect(readPageEmbedContent({ pageId: "p1", headingBlockId: "h1" })).toEqual({
      pageId: "p1",
      headingBlockId: "h1",
    });
  });

  it("returns null while no page is chosen or the value is damaged", () => {
    expect(readPageEmbedContent({})).toBeNull();
    expect(readPageEmbedContent({ pageId: "" })).toBeNull();
    expect(readPageEmbedContent({ pageId: 42 })).toBeNull();
  });

  it("treats a missing heading id as the whole page", () => {
    expect(readPageEmbedContent({ pageId: "p1", headingBlockId: undefined })).toEqual({
      pageId: "p1",
    });
    expect(readPageEmbedContent({ pageId: "p1", headingBlockId: null })).toEqual({
      pageId: "p1",
    });
  });

  it("does not widen a damaged heading id to the whole page", () => {
    expect(readPageEmbedContent({ pageId: "p1", headingBlockId: "" })).toBeNull();
    expect(readPageEmbedContent({ pageId: "p1", headingBlockId: 7 })).toBeNull();
  });
});

describe("getLinkedPageIds", () => {
  it("counts the page of an embed as a link", () => {
    expect(getLinkedPageIds({ type: "pageEmbed", content: { pageId: "p1" } })).toEqual(["p1"]);
  });

  it("has no link for an embed with no page yet", () => {
    expect(getLinkedPageIds({ type: "pageEmbed", content: {} })).toEqual([]);
  });

  it("reads the chips of a text block", () => {
    const html =
      '<p><span data-page-link="" data-page-id="p2" class="page-link-chip">↗ B</span></p>';
    expect(getLinkedPageIds({ type: "paragraph", content: { html } })).toEqual(["p2"]);
  });

  it("has no links for a block without text", () => {
    expect(getLinkedPageIds({ type: "divider", content: {} })).toEqual([]);
  });
});

describe("getEmbeddedBlocks", () => {
  it("returns the whole page in reading order, toggle children after their toggle", () => {
    const toggle = text("toggle", 1);
    const child = text("paragraph", 0, { parentBlockId: toggle.id });
    const first = text("paragraph", 0);
    const last = text("paragraph", 2);
    const other = makeBlock("paragraph", { html: "<p>elsewhere</p>" }, { pageId: "other" });
    const result = getEmbeddedBlocks(byId([last, child, toggle, first, other]), PAGE);
    expect(ids(result)).toEqual([first.id, toggle.id, child.id, last.id]);
  });

  it("returns an empty list for a page with no blocks", () => {
    expect(getEmbeddedBlocks({}, PAGE)).toEqual([]);
  });

  it("shows a heading and what follows it up to the next heading of the same level", () => {
    const intro = text("heading1", 0);
    const introBody = text("paragraph", 1);
    const setup = text("heading1", 2);
    const setupBody = text("paragraph", 3);
    const blocks = byId([intro, introBody, setup, setupBody]);
    expect(ids(getEmbeddedBlocks(blocks, PAGE, intro.id))).toEqual([intro.id, introBody.id]);
    expect(ids(getEmbeddedBlocks(blocks, PAGE, setup.id))).toEqual([setup.id, setupBody.id]);
  });

  it("keeps deeper headings inside the section and stops at a higher one", () => {
    const top = text("heading1", 0);
    const middle = text("heading2", 1);
    const deep = text("heading3", 2);
    const sibling = text("heading2", 3);
    const next = text("heading1", 4);
    const blocks = byId([top, middle, deep, sibling, next]);
    expect(ids(getEmbeddedBlocks(blocks, PAGE, top.id))).toEqual([
      top.id,
      middle.id,
      deep.id,
      sibling.id,
    ]);
    expect(ids(getEmbeddedBlocks(blocks, PAGE, middle.id))).toEqual([middle.id, deep.id]);
  });

  it("runs to the end of the page when no heading follows", () => {
    const heading = text("heading2", 0);
    const body = text("paragraph", 1);
    expect(ids(getEmbeddedBlocks(byId([heading, body]), PAGE, heading.id))).toEqual([
      heading.id,
      body.id,
    ]);
  });

  it("finds a heading that sits inside a toggle", () => {
    const toggle = text("toggle", 0);
    const heading = text("heading2", 0, { parentBlockId: toggle.id });
    const body = text("paragraph", 1, { parentBlockId: toggle.id });
    expect(ids(getEmbeddedBlocks(byId([toggle, heading, body]), PAGE, heading.id))).toEqual([
      heading.id,
      body.id,
    ]);
  });

  it("returns null when the block is gone, is not a heading, or is on another page", () => {
    const paragraph = text("paragraph", 0);
    const foreign = makeBlock("heading1", { html: "<p>x</p>" }, { pageId: "other" });
    const blocks = byId([paragraph, foreign]);
    expect(getEmbeddedBlocks(blocks, PAGE, "missing")).toBeNull();
    expect(getEmbeddedBlocks(blocks, PAGE, paragraph.id)).toBeNull();
    expect(getEmbeddedBlocks(blocks, PAGE, foreign.id)).toBeNull();
  });
});

describe("getEmbeddedNesting", () => {
  it("counts the toggles a block sits in", () => {
    const toggle = text("toggle", 0);
    const child = text("paragraph", 0, { parentBlockId: toggle.id });
    const nestedToggle = text("toggle", 1, { parentBlockId: toggle.id });
    const grandchild = text("paragraph", 0, { parentBlockId: nestedToggle.id });
    const all = [toggle, child, nestedToggle, grandchild];
    const nesting = getEmbeddedNesting(all, byId(all));
    expect([...nesting.values()]).toEqual([0, 1, 1, 2]);
  });

  it("is relative to the shallowest block, as for a section that starts inside a toggle", () => {
    const toggle = text("toggle", 0);
    const heading = text("heading2", 0, { parentBlockId: toggle.id });
    const body = text("paragraph", 1, { parentBlockId: toggle.id });
    const nesting = getEmbeddedNesting([heading, body], byId([toggle, heading, body]));
    expect([...nesting.values()]).toEqual([0, 0]);
  });

  it("stops on a damaged parent loop instead of hanging", () => {
    const a = text("paragraph", 0);
    const b = text("paragraph", 1, { parentBlockId: a.id });
    a.parentBlockId = b.id;
    expect(() => getEmbeddedNesting([a, b], byId([a, b]))).not.toThrow();
  });

  it("handles no blocks", () => {
    expect(getEmbeddedNesting([], {}).size).toBe(0);
  });
});

describe("getEmbedBlocker", () => {
  it("allows an embed in a normal page", () => {
    expect(getEmbedBlocker(["host"], "source")).toBeNull();
  });

  it("blocks a page that embeds itself", () => {
    expect(getEmbedBlocker(["host"], "host")).toBe("cycle");
  });

  it("blocks A embeds B embeds A, wherever the loop closes", () => {
    expect(getEmbedBlocker(["a", "b"], "a")).toBe("cycle");
    expect(getEmbedBlocker(["host", "b", "c"], "b")).toBe("cycle");
  });

  it("allows embeds inside an embed up to the depth limit", () => {
    expect(MAX_EMBED_DEPTH).toBe(2);
    expect(getEmbedBlocker(["host", "level1"], "level2")).toBeNull();
  });

  it("gives a link beyond the depth limit", () => {
    expect(getEmbedBlocker(["host", "level1", "level2"], "level3")).toBe("tooDeep");
  });

  it("reports a cycle before the depth limit", () => {
    expect(getEmbedBlocker(["host", "level1", "level2"], "host")).toBe("cycle");
  });
});
