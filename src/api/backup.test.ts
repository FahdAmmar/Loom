import { beforeEach, describe, expect, it } from "vitest";

import { initDb } from "@/api/_mockDb";
import { exportWorkspace } from "@/api/backup";
import { parseWorkspaceExport } from "@/api/backupSchema";

beforeEach(async () => {
  await initDb();
});

describe("parseWorkspaceExport", () => {
  it("accepts a real export of the seed workspace", async () => {
    const exported = await exportWorkspace("default");
    const parsed = parseWorkspaceExport(JSON.stringify(exported));
    expect(parsed.pages.length).toBe(exported.pages.length);
    expect(parsed.blocks.length).toBe(exported.blocks.length);
    expect(parsed.templates.length).toBe(exported.templates.length);
  });

  it("rejects invalid JSON", () => {
    expect(() => parseWorkspaceExport("{nope")).toThrow(/valid JSON/);
  });

  it("rejects a file from a newer Loom version", () => {
    expect(() => parseWorkspaceExport(JSON.stringify({ formatVersion: 99 }))).toThrow(/newer/);
  });

  it("points at the first invalid field", async () => {
    const exported = await exportWorkspace("default");
    const broken = { ...exported, pages: [{ ...exported.pages[0], title: 42 }] };
    expect(() => parseWorkspaceExport(JSON.stringify(broken))).toThrow(/pages\[0\]\.title/);
  });

  it("rejects an unknown block type", async () => {
    const exported = await exportWorkspace("default");
    const broken = { ...exported, blocks: [{ ...exported.blocks[0], type: "script" }] };
    expect(() => parseWorkspaceExport(JSON.stringify(broken))).toThrow(/blocks\[0\]\.type/);
  });

  it("accepts a table-of-contents block", async () => {
    const exported = await exportWorkspace("default");
    const toc = { ...exported.blocks[0], id: "toc-1", type: "toc", content: {} };
    const withToc = { ...exported, blocks: [...exported.blocks, toc] };
    const parsed = parseWorkspaceExport(JSON.stringify(withToc));
    expect(parsed.blocks.at(-1)?.type).toBe("toc");
  });

  it("accepts a page embed block and keeps what it points at", async () => {
    const exported = await exportWorkspace("default");
    const embed = {
      ...exported.blocks[0],
      id: "embed-1",
      type: "pageEmbed",
      content: { pageId: "page-9", headingBlockId: "block-9" },
    };
    const parsed = parseWorkspaceExport(
      JSON.stringify({ ...exported, blocks: [...exported.blocks, embed] }),
    );
    expect(parsed.blocks.at(-1)).toMatchObject({
      type: "pageEmbed",
      content: { pageId: "page-9", headingBlockId: "block-9" },
    });
  });

  it("keeps a page's aliases, and still accepts pages saved without them", async () => {
    const exported = await exportWorkspace("default");
    const [first, ...rest] = exported.pages;
    const withAlias = { ...exported, pages: [{ ...first, aliases: ["JS"] }, ...rest] };
    const parsed = parseWorkspaceExport(JSON.stringify(withAlias));
    expect(parsed.pages[0]?.aliases).toEqual(["JS"]);
    expect(parsed.pages[1]?.aliases).toBeUndefined();
  });

  it("rejects an alias list that is longer than a page may have", async () => {
    const exported = await exportWorkspace("default");
    const tooMany = Array.from({ length: 11 }, (_, i) => `alias ${i}`);
    const broken = { ...exported, pages: [{ ...exported.pages[0], aliases: tooMany }] };
    expect(() => parseWorkspaceExport(JSON.stringify(broken))).toThrow(/pages\[0\]\.aliases/);
  });

  it("accepts multi-select and URL properties", async () => {
    const exported = await exportWorkspace("default");
    const pageId = exported.pages[0]!.id;
    const properties = [
      {
        id: "p1",
        pageId,
        key: "Tags",
        type: "multiSelect",
        value: ["A", "B"],
        options: ["A", "B"],
      },
      { id: "p2", pageId, key: "Source", type: "url", value: "https://example.com/" },
      { id: "p3", pageId, key: "Empty", type: "multiSelect", value: null },
    ];
    const parsed = parseWorkspaceExport(
      JSON.stringify({ ...exported, pageProperties: properties }),
    );
    expect(parsed.pageProperties.map((property) => property.value)).toEqual([
      ["A", "B"],
      "https://example.com/",
      null,
    ]);
  });

  it("rejects a multi-select value with more choices than a property may have", async () => {
    const exported = await exportWorkspace("default");
    const pageId = exported.pages[0]!.id;
    const tooMany = Array.from({ length: 21 }, (_, i) => `choice ${i}`);
    const broken = {
      ...exported,
      pageProperties: [{ id: "p1", pageId, key: "Tags", type: "multiSelect", value: tooMany }],
    };
    expect(() => parseWorkspaceExport(JSON.stringify(broken))).toThrow(/pageProperties\[0\]/);
  });

  it("keeps a relation, its edge and an edge's property id", async () => {
    const exported = await exportWorkspace("default");
    const [from, to] = exported.pages;
    const properties = [
      { id: "p1", pageId: from!.id, key: "Project", type: "relation", value: [to!.id] },
    ];
    const links = [
      { id: "l1", sourcePageId: from!.id, targetPageId: to!.id, sourcePropertyId: "p1" },
    ];
    const parsed = parseWorkspaceExport(
      JSON.stringify({ ...exported, pageProperties: properties, links }),
    );
    expect(parsed.pageProperties[0]?.value).toEqual([to!.id]);
    expect(parsed.links[0]?.sourcePropertyId).toBe("p1");
  });

  it("accepts a relation with more pages than a multi-select may have choices", async () => {
    const exported = await exportWorkspace("default");
    const pageId = exported.pages[0]!.id;
    const ids = Array.from({ length: 60 }, (_, i) => `page-${i}`);
    const parsed = parseWorkspaceExport(
      JSON.stringify({
        ...exported,
        pageProperties: [{ id: "p1", pageId, key: "Project", type: "relation", value: ids }],
      }),
    );
    expect(parsed.pageProperties[0]?.value).toHaveLength(60);
  });

  it("rejects a relation with more pages than it may hold", async () => {
    const exported = await exportWorkspace("default");
    const pageId = exported.pages[0]!.id;
    const ids = Array.from({ length: 101 }, (_, i) => `page-${i}`);
    const broken = {
      ...exported,
      pageProperties: [{ id: "p1", pageId, key: "Project", type: "relation", value: ids }],
    };
    expect(() => parseWorkspaceExport(JSON.stringify(broken))).toThrow(/pageProperties\[0\]/);
  });

  it("fills missing secondary tables with empty arrays", async () => {
    const { workspace, pages, blocks, formatVersion, exportedAt } =
      await exportWorkspace("default");
    const parsed = parseWorkspaceExport(
      JSON.stringify({ formatVersion, exportedAt, workspace, pages, blocks }),
    );
    expect(parsed.links).toEqual([]);
    expect(parsed.templates).toEqual([]);
  });
});
