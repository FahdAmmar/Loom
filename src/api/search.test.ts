import { describe, expect, it } from "vitest";

import { mockDb } from "@/api/_mockDb";
import type { MockDb } from "@/api/_mockDb";
import { search } from "@/api/search";
import { makeBlock, makePage } from "@/test/fixtures";

/** Replaces the entire mock db with a minimal, isolated one — search scans
 * the whole workspace by design (this app is single-workspace), so tests
 * need a clean slate rather than the auto-seeded demo content. */
function seed(
  pages: ReturnType<typeof makePage>[],
  blocks: ReturnType<typeof makeBlock>[] = [],
) {
  const db: MockDb = {
    workspaces: {},
    pages: {},
    blocks: {},
    links: {},
    tags: {},
    pageTags: {},
    pageProperties: {},
    templates: {},
    pageVersions: {},
  };
  for (const page of pages) db.pages[page.id] = page;
  for (const block of blocks) db.blocks[block.id] = block;
  mockDb.write(db);
}

describe("search", () => {
  it("returns nothing for an empty or whitespace-only query", async () => {
    seed([makePage({ title: "Roadmap" })]);
    expect(await search("")).toEqual([]);
    expect(await search("   ")).toEqual([]);
  });

  it("finds an exact title match", async () => {
    const page = makePage({ title: "Weekly Planner" });
    seed([page]);

    const results = await search("Weekly Planner");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ matchType: "title", page: { id: page.id } });
  });

  it("tolerates a typo in the title (fuzzy matching)", async () => {
    const page = makePage({ title: "Getting Started" });
    seed([page]);

    const results = await search("Geting Started"); // one typo
    expect(results.some((r) => r.page.id === page.id)).toBe(true);
  });

  it("falls back to a content match with a snippet when the title doesn't match", async () => {
    const page = makePage({ title: "Journal" });
    seed(
      [page],
      [
        makeBlock(
          "paragraph",
          { html: "Remember to water the plants today." },
          { pageId: page.id },
        ),
      ],
    );

    const results = await search("water the plants");
    expect(results).toHaveLength(1);
    expect(results[0].matchType).toBe("content");
    expect(results[0].snippet).toContain("water the plants");
  });

  it("prefers a title match over a content match on a different page", async () => {
    const titlePage = makePage({ title: "Bug Tracker" });
    const contentPage = makePage({ title: "Notes" });
    seed(
      [titlePage, contentPage],
      [
        makeBlock(
          "paragraph",
          { html: "See the Bug Tracker for open issues." },
          { pageId: contentPage.id },
        ),
      ],
    );

    const results = await search("Bug Tracker");
    expect(results[0]).toMatchObject({ matchType: "title", page: { id: titlePage.id } });
  });

  it("returns at most one result per page", async () => {
    const page = makePage({ title: "Journal" });
    seed(
      [page],
      [
        makeBlock(
          "paragraph",
          { html: "First mention of coffee." },
          { pageId: page.id, order: 0 },
        ),
        makeBlock(
          "paragraph",
          { html: "Second mention of coffee." },
          { pageId: page.id, order: 1 },
        ),
      ],
    );

    const results = await search("coffee");
    expect(results).toHaveLength(1);
  });

  it("finds no results for a completely unrelated query", async () => {
    seed([makePage({ title: "Roadmap" })]);
    expect(await search("xyzzy nonexistent query")).toEqual([]);
  });

  it("reports a highlight range on a title match that points at the matched substring", async () => {
    const page = makePage({ title: "Weekly Planner" });
    seed([page]);

    const [result] = await search("Weekly Planner");
    expect(result.highlightStart).toBeDefined();
    expect(result.highlightEnd).toBeDefined();
    expect(
      page.title.slice(result.highlightStart, result.highlightEnd).toLowerCase(),
    ).toContain("weekly");
  });

  it("reports a highlight range on a content match that points at the matched substring within the snippet", async () => {
    const page = makePage({ title: "Journal" });
    seed(
      [page],
      [
        makeBlock(
          "paragraph",
          { html: "Remember to water the plants today." },
          { pageId: page.id },
        ),
      ],
    );

    const [result] = await search("water the plants");
    expect(result.snippet).toBeDefined();
    const highlighted = result.snippet?.slice(result.highlightStart, result.highlightEnd);
    expect(highlighted?.toLowerCase()).toContain("water");
  });

  // Regression: search used to scan every row, including pages in the trash.
  describe("pages in the trash", () => {
    const trashed = { deletedAt: "2026-01-02T00:00:00.000Z" };

    it("are not found by title", async () => {
      seed([makePage({ title: "Old Roadmap", ...trashed })]);
      expect(await search("Old Roadmap")).toEqual([]);
    });

    it("are not found by content", async () => {
      const page = makePage({ title: "Journal", ...trashed });
      seed(
        [page],
        [
          makeBlock(
            "paragraph",
            { html: "Remember to water the plants." },
            { pageId: page.id },
          ),
        ],
      );
      expect(await search("water the plants")).toEqual([]);
    });

    it("do not hide a live page that matches the same query", async () => {
      const live = makePage({ title: "Roadmap" });
      seed([live, makePage({ title: "Roadmap", ...trashed })]);

      const results = await search("Roadmap");
      expect(results.map((r) => r.page.id)).toEqual([live.id]);
    });
  });

  it("returns at most 20 results", async () => {
    seed(Array.from({ length: 30 }, (_, i) => makePage({ title: `Meeting notes ${i}` })));
    expect(await search("Meeting notes")).toHaveLength(20);
  });

  describe("text folding", () => {
    const body = (pageId: string, html: string) => makeBlock("paragraph", { html }, { pageId });

    it("finds a word that appears late in a long paragraph", async () => {
      const page = makePage({ title: "Journal" });
      const html = `${"filler words ".repeat(12)}zebra appears late in this long paragraph`;
      seed([page], [body(page.id, html)]);

      const [result] = await search("zebra");
      expect(result).toMatchObject({ matchType: "content", page: { id: page.id } });
      expect(result.snippet?.slice(result.highlightStart, result.highlightEnd)).toBe("zebra");
    });

    it("finds Arabic text whether or not the query has diacritics", async () => {
      const page = makePage({ title: "Diary" });
      seed([page], [body(page.id, "ذهب الطالب إلى مَدرَسةٍ جديدة")]);

      expect((await search("مدرسة"))[0]).toMatchObject({ matchType: "content" });
    });

    it("finds a ta marbuta word typed with heh, and the reverse", async () => {
      const withTaMarbuta = makePage({ title: "مدرسة" });
      seed([withTaMarbuta]);
      expect((await search("مدرسه"))[0]?.page.id).toBe(withTaMarbuta.id);

      const withHeh = makePage({ title: "مدرسه" });
      seed([withHeh]);
      expect((await search("مدرسة"))[0]?.page.id).toBe(withHeh.id);
    });

    it("highlights the original title, diacritics included", async () => {
      const page = makePage({ title: "مَدرَسةٌ جميلة" });
      seed([page]);

      const [result] = await search("مدرسه");
      expect(page.title.slice(result.highlightStart, result.highlightEnd)).toBe("مَدرَسةٌ");
    });
  });
});
