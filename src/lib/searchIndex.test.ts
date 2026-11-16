import { describe, expect, it } from "vitest";

import { buildSearchIndex, querySearchIndex } from "@/lib/searchIndex";
import { makeBlock, makePage } from "@/test/fixtures";
import type { Block, Page, PageTag, Tag } from "@/types/entities";

interface Data {
  pages?: Page[];
  blocks?: Block[];
  tags?: Tag[];
  pageTags?: PageTag[];
}

const tag = (id: string, name: string): Tag => ({
  id,
  workspaceId: "ws-1",
  name,
  color: "#000",
});

function query(text: string, data: Data) {
  const index = buildSearchIndex({ pages: [], blocks: [], tags: [], pageTags: [], ...data });
  return querySearchIndex(index, text);
}

const paragraph = (pageId: string, html: string, order = 0) =>
  makeBlock("paragraph", { html }, { pageId, order });

describe("searchIndex — building", () => {
  it("indexes nothing for an empty workspace", () => {
    expect(query("anything", {})).toEqual([]);
  });

  it("skips pages in the trash, together with their blocks and tags", () => {
    const trashed = makePage({ title: "Zebra", deletedAt: "2026-01-02T00:00:00.000Z" });
    const t = tag("t1", "zebrafish");
    const data: Data = {
      pages: [trashed],
      blocks: [paragraph(trashed.id, "zebra stripes")],
      tags: [t],
      pageTags: [{ pageId: trashed.id, tagId: t.id }],
    };
    expect(query("zebra", data)).toEqual([]);
    expect(query("stripes", data)).toEqual([]);
    expect(query("zebrafish", data)).toEqual([]);
  });

  it("ignores blocks and tag links that point at a page or tag that does not exist", () => {
    const page = makePage({ title: "Journal" });
    const data: Data = {
      pages: [page],
      blocks: [paragraph("page-missing", "orphan words")],
      pageTags: [{ pageId: page.id, tagId: "tag-missing" }],
    };
    expect(query("orphan", data)).toEqual([]);
    expect(query("tag-missing", data)).toEqual([]);
  });

  it("does not index blocks without searchable text", () => {
    const page = makePage({ title: "Journal" });
    const data: Data = { pages: [page], blocks: [paragraph(page.id, "<p></p>")] };
    expect(query("journal", data).map((r) => r.matchType)).toEqual(["title"]);
  });
});

describe("searchIndex — querying", () => {
  it("returns nothing for a blank query", () => {
    const page = makePage({ title: "Roadmap" });
    expect(query("", { pages: [page] })).toEqual([]);
    expect(query("   ", { pages: [page] })).toEqual([]);
  });

  it("matches a title and highlights the matched range", () => {
    const page = makePage({ title: "Weekly Planner" });
    const [result] = query("planner", { pages: [page] });

    expect(result).toMatchObject({
      matchType: "title",
      page: { id: page.id, title: page.title },
    });
    expect(page.title.slice(result.highlightStart, result.highlightEnd).toLowerCase()).toBe(
      "planner",
    );
  });

  it("exposes only id, title and icon of the page", () => {
    const page = makePage({ title: "Roadmap", icon: "🗺️", isFavorite: true });
    const [result] = query("roadmap", { pages: [page] });
    expect(result.page).toEqual({ id: page.id, title: "Roadmap", icon: "🗺️" });
  });

  it("matches a content block and highlights the match inside the snippet", () => {
    const page = makePage({ title: "Journal" });
    const [result] = query("needle", {
      pages: [page],
      blocks: [paragraph(page.id, "a needle early")],
    });

    expect(result.matchType).toBe("content");
    expect(result.snippet).toBe("a needle early");
    expect(result.snippet?.slice(result.highlightStart, result.highlightEnd)).toBe("needle");
  });

  it("cuts a long block down to a snippet that still contains the highlight", () => {
    const page = makePage({ title: "Journal" });
    const text = `a needle ${"filler words ".repeat(12)}`;
    const [result] = query("needle", { pages: [page], blocks: [paragraph(page.id, text)] });

    expect(result.snippet?.endsWith("…")).toBe(true);
    expect(result.snippet?.length).toBeLessThan(text.length);
    expect(result.snippet?.slice(result.highlightStart, result.highlightEnd)).toBe("needle");
  });

  it("matches a tag, reporting the tag and no highlight", () => {
    const page = makePage({ title: "Untitled thing" });
    const t = tag("t1", "Zebrafish");
    const [result] = query("zebra", {
      pages: [page],
      tags: [t],
      pageTags: [{ pageId: page.id, tagId: t.id }],
    });

    expect(result).toEqual({
      page: { id: page.id, title: page.title, icon: undefined },
      matchType: "tag",
      tagName: "Zebrafish",
    });
  });

  it.each(["Zebra", "ZEBRAFISH", "#zebra", "#Zebra ", "  # zebra"])(
    "matches the tag when the query is %j",
    (text) => {
      const page = makePage({ title: "Untitled thing" });
      const t = tag("t1", "zebrafish");
      const results = query(text, {
        pages: [page],
        tags: [t],
        pageTags: [{ pageId: page.id, tagId: t.id }],
      });
      expect(results.map((r) => r.matchType)).toEqual(["tag"]);
    },
  );

  it("does not match every tag for a bare #", () => {
    const page = makePage({ title: "Untitled thing" });
    const t = tag("t1", "zebrafish");
    const results = query("#", {
      pages: [page],
      tags: [t],
      pageTags: [{ pageId: page.id, tagId: t.id }],
    });
    expect(results.filter((r) => r.matchType === "tag")).toEqual([]);
  });

  it("reports a page with several matching tags once, naming the first", () => {
    const page = makePage({ title: "Untitled thing" });
    const [a, b] = [tag("t1", "quokka-a"), tag("t2", "quokka-b")];
    const results = query("quokka", {
      pages: [page],
      tags: [a, b],
      pageTags: [
        { pageId: page.id, tagId: a.id },
        { pageId: page.id, tagId: b.id },
      ],
    });
    expect(results).toHaveLength(1);
    expect(results[0].tagName).toBe("quokka-a");
  });

  it("reports each page once, by its best match: title, then tag, then content", () => {
    const [byTitle, byTag, byContent, byBoth] = [
      makePage({ title: "Quokka facts" }),
      makePage({ title: "Aardvark" }),
      makePage({ title: "Journal" }),
      makePage({ title: "Quokka diary" }),
    ];
    const t = tag("t1", "quokka-tag");
    const results = query("quokka", {
      pages: [byContent, byTag, byTitle, byBoth],
      blocks: [paragraph(byContent.id, "I saw a quokka"), paragraph(byBoth.id, "quokka again")],
      tags: [t],
      pageTags: [
        { pageId: byTag.id, tagId: t.id },
        { pageId: byBoth.id, tagId: t.id },
      ],
    });

    expect(results.map((r) => r.matchType)).toEqual(["title", "title", "tag", "content"]);
    expect(new Set(results.map((r) => r.page.id)).size).toBe(4);
    expect(results.at(-1)?.page.id).toBe(byContent.id);
  });

  it("returns at most 20 results", () => {
    const pages = Array.from({ length: 30 }, (_, i) =>
      makePage({ title: `Meeting notes ${i}` }),
    );
    expect(query("Meeting notes", { pages })).toHaveLength(20);
  });

  it("answers repeated queries from one index without changing the answer", () => {
    const page = makePage({ title: "Weekly Planner" });
    const index = buildSearchIndex({ pages: [page], blocks: [], tags: [], pageTags: [] });

    const first = querySearchIndex(index, "planner");
    expect(querySearchIndex(index, "weekly")).toHaveLength(1);
    expect(querySearchIndex(index, "planner")).toEqual(first);
  });
});

describe("searchIndex — match position (Fuse location)", () => {
  const journal = makePage({ title: "Journal" });
  const longText = `${"filler words ".repeat(12)}zebra appears late in this long paragraph`;

  it("finds a word that appears far from the start of a long block", () => {
    const [result] = query("zebra", {
      pages: [journal],
      blocks: [paragraph(journal.id, longText)],
    });

    expect(result?.matchType).toBe("content");
    expect(result.snippet?.slice(result.highlightStart, result.highlightEnd)).toBe("zebra");
  });

  it("finds a word far into a short title", () => {
    const page = makePage({ title: `${"Quarterly review of the roadmap — ".repeat(2)}zebra` });
    expect(query("zebra", { pages: [page] })[0]).toMatchObject({ matchType: "title" });
  });
});

describe("searchIndex — Arabic-aware matching", () => {
  // A neutral title: an Arabic one would itself fuzzy-match the queries below and win over content.
  const school = makePage({ title: "Diary" });

  it.each([
    ["with diacritics in the text, none in the query", "مَدرَسة", "مدرسة"],
    ["with ta marbuta in the text and heh in the query", "مدرسة", "مدرسه"],
    ["with an alef with hamza in the text", "أحمد", "احمد"],
    ["with alef maksura in the text and yeh in the query", "موسى", "موسي"],
    ["with tatweel in the text", "كـــتاب", "كتاب"],
    [
      "with Arabic-Indic digits in the text and Western digits in the query",
      "عام ٢٠٢٦",
      "2026",
    ],
    [
      "with Western digits in the text and Arabic-Indic digits in the query",
      "عام 2026",
      "٢٠٢٦",
    ],
    ["with Latin accents in the text", "Café Résumé", "cafe resume"],
  ])("finds a content block %s", (_label, text, wanted) => {
    const [result] = query(wanted, { pages: [school], blocks: [paragraph(school.id, text)] });

    expect(result?.matchType).toBe("content");
  });

  it("finds a title whatever the diacritics or ta marbuta spelling", () => {
    const page = makePage({ title: "مَدرَسةٌ جميلة" });

    expect(query("مدرسة", { pages: [page] })[0]).toMatchObject({ matchType: "title" });
    expect(query("مدرسه", { pages: [page] })[0]).toMatchObject({ matchType: "title" });
  });

  it("highlights the original title text, including diacritics that follow the match", () => {
    const page = makePage({ title: "مَدرَسةٌ جميلة" });
    const [result] = query("مدرسه", { pages: [page] });

    expect(page.title.slice(result.highlightStart, result.highlightEnd)).toBe("مَدرَسةٌ");
  });

  it("highlights the original snippet text, including diacritics that follow the match", () => {
    const text = "ذهبَ الطالبُ إلى المَدرَسةِ صباحًا";
    const diary = makePage({ title: "Diary" });
    const [hit] = query("مدرسه", { pages: [diary], blocks: [paragraph(diary.id, text)] });
    expect(hit.snippet?.slice(hit.highlightStart, hit.highlightEnd)).toBe("مَدرَسةِ");
  });

  it("keeps the highlight on the right letters when the snippet was trimmed", () => {
    const diary = makePage({ title: "Diary" });
    const text = `${"كلمات مَحشوّة ".repeat(15)}المَدرَسةِ ${"كلمات مَحشوّة ".repeat(15)}`;
    const [hit] = query("مدرسه", { pages: [diary], blocks: [paragraph(diary.id, text)] });

    expect(hit.snippet?.startsWith("…")).toBe(true);
    expect(hit.snippet?.slice(hit.highlightStart, hit.highlightEnd)).toBe("مَدرَسةِ");
  });

  it("matches a tag name by its folded spelling", () => {
    const page = makePage({ title: "Untitled thing" });
    const data: Data = {
      pages: [page],
      tags: [tag("t1", "مَدرَسة"), tag("t2", "Café")],
      pageTags: [{ pageId: page.id, tagId: "t1" }],
    };

    expect(query("#مدرسه", data)[0]).toMatchObject({ matchType: "tag", tagName: "مَدرَسة" });
    expect(
      query("CAFE", { ...data, pageTags: [{ pageId: page.id, tagId: "t2" }] })[0],
    ).toMatchObject({ matchType: "tag", tagName: "Café" });
  });

  it("returns nothing for a query made only of ignorable marks", () => {
    const diary = makePage({ title: "Diary" });
    expect(query("ـَـ", { pages: [diary], blocks: [paragraph(diary.id, "text")] })).toEqual([]);
  });
});

describe("searchIndex — aliases", () => {
  it("finds a page by an alias and names the alias, without a title highlight", () => {
    const page = makePage({ title: "JavaScript", aliases: ["JS"] });
    const results = query("js", { pages: [page, makePage({ title: "Journal" })] });

    expect(results[0]).toMatchObject({
      matchType: "title",
      aliasName: "JS",
      page: { id: page.id, title: "JavaScript" },
    });
    expect(results[0]?.highlightStart).toBeUndefined();
    expect(results[0]?.highlightEnd).toBeUndefined();
  });

  it("lists a page once when its title and its alias both match", () => {
    const page = makePage({ title: "Script notes", aliases: ["Scripting"] });
    const results = query("script", { pages: [page] });

    expect(results.filter((r) => r.page.id === page.id)).toHaveLength(1);
  });

  it("does not name an alias when the title is what matched", () => {
    const page = makePage({ title: "JavaScript", aliases: ["JS"] });
    const [result] = query("javascript", { pages: [page] });

    expect(result?.aliasName).toBeUndefined();
    expect(result?.highlightStart).toBeDefined();
  });

  it("returns each page that shares an alias", () => {
    const first = makePage({ title: "Alpha", aliases: ["shared"] });
    const second = makePage({ title: "Beta", aliases: ["shared"] });
    const ids = query("shared", { pages: [first, second] }).map((r) => r.page.id);

    expect(ids.sort()).toEqual([first.id, second.id].sort());
  });

  it("folds Arabic and accented aliases like titles", () => {
    const arabic = makePage({ title: "Page A", aliases: ["مَدرَسة"] });
    const accented = makePage({ title: "Page B", aliases: ["Café"] });

    expect(query("مدرسه", { pages: [arabic] })[0]?.aliasName).toBe("مَدرَسة");
    expect(query("cafe", { pages: [accented] })[0]?.aliasName).toBe("Café");
  });

  it("does not index the aliases of a trashed page", () => {
    const trashed = makePage({
      title: "Old",
      aliases: ["gone"],
      deletedAt: "2026-01-01T00:00:00.000Z",
    });

    expect(query("gone", { pages: [trashed] })).toEqual([]);
  });
});
