import { beforeEach, describe, expect, it, vi } from "vitest";

import * as blocksApi from "@/api/blocks";
import * as pagesApi from "@/api/pages";
import { search } from "@/api/search";
import * as tagsApi from "@/api/tags";
import * as searchIndex from "@/lib/searchIndex";

// Counts index builds while keeping the real implementation.
vi.mock("@/lib/searchIndex", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/searchIndex")>();
  return { ...actual, buildSearchIndex: vi.fn(actual.buildSearchIndex) };
});

const WS = "default";
const builds = () => vi.mocked(searchIndex.buildSearchIndex).mock.calls.length;

beforeEach(() => {
  vi.mocked(searchIndex.buildSearchIndex).mockClear();
});

describe("search — index cache", () => {
  it("builds the index once for any number of searches", async () => {
    await search("pl");
    await search("pla");
    await search("plan");

    expect(builds()).toBe(1);
  });

  it("does not build an index for a blank query", async () => {
    await search("   ");
    expect(builds()).toBe(0);
  });

  it("finds a page created after the index was built", async () => {
    await search("warmup");
    await pagesApi.createPage({ workspaceId: WS, parentId: null, title: "Zebrafish handbook" });

    const results = await search("zebrafish");

    expect(results.map((r) => r.page.title)).toEqual(["Zebrafish handbook"]);
    expect(builds()).toBe(2);
  });

  it("forgets a page once it is moved to the trash, and finds it again on restore", async () => {
    const page = await pagesApi.createPage({
      workspaceId: WS,
      parentId: null,
      title: "Quokka",
    });
    expect((await search("quokka")).map((r) => r.page.id)).toEqual([page.id]);

    await pagesApi.deletePage(page.id);
    expect(await search("quokka")).toEqual([]);

    await pagesApi.restorePage(page.id);
    expect((await search("quokka")).map((r) => r.page.id)).toEqual([page.id]);
  });

  it("follows a rename", async () => {
    const page = await pagesApi.createPage({
      workspaceId: WS,
      parentId: null,
      title: "Quokka",
    });
    expect(await search("quokka")).toHaveLength(1);

    await pagesApi.renamePage(page.id, "Zebrafish");

    expect(await search("quokka")).toEqual([]);
    expect((await search("zebrafish")).map((r) => r.page.id)).toEqual([page.id]);
  });

  it("follows a block edit", async () => {
    const page = await pagesApi.createPage({
      workspaceId: WS,
      parentId: null,
      title: "Journal",
    });
    const block = await blocksApi.createBlock({
      pageId: page.id,
      type: "paragraph",
      content: { html: "<p>zebrafish</p>" },
    });
    expect(await search("zebrafish")).toHaveLength(1);

    await blocksApi.updateBlock(block.id, { content: { html: "<p>quokka</p>" } });

    expect(await search("zebrafish")).toEqual([]);
    expect((await search("quokka")).map((r) => r.page.id)).toEqual([page.id]);
  });

  it("follows a tag assignment", async () => {
    const page = await pagesApi.createPage({ workspaceId: WS, parentId: null, title: "Plain" });
    const tag = await tagsApi.createTag(WS, "zebrafish");
    expect(await search("zebrafish")).toEqual([]);

    await tagsApi.setPageTags(page.id, [tag.id]);

    expect((await search("zebrafish")).map((r) => r.matchType)).toEqual(["tag"]);
  });
});
