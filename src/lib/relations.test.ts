import { describe, expect, it } from "vitest";

import {
  cleanRelationIds,
  pruneRelationValues,
  readRelationIds,
  relationTargetIds,
  resolveRelation,
  withRelationTitles,
} from "@/lib/relations";
import { makePage } from "@/test/fixtures";
import type { PageProperty } from "@/types/entities";

function relation(id: string, pageId: string, value: PageProperty["value"]): PageProperty {
  return { id, pageId, key: "Project", type: "relation", value };
}

describe("readRelationIds", () => {
  it("keeps the order and drops repeats", () => {
    expect(readRelationIds(["b", "a", "b"])).toEqual(["b", "a"]);
  });

  it("reads anything that is not a list as no pages", () => {
    expect(readRelationIds(null)).toEqual([]);
    expect(readRelationIds(undefined)).toEqual([]);
    expect(readRelationIds("page-a")).toEqual([]);
    expect(readRelationIds(3)).toEqual([]);
  });

  it("drops empty and non-string entries from a damaged list", () => {
    expect(readRelationIds(["a", "", 7, null] as unknown as string[])).toEqual(["a"]);
  });
});

describe("resolveRelation", () => {
  const live = makePage({ id: "live", title: "Live" });
  const pagesById = { live };

  it("separates the pages that exist from the ids that do not, in picked order", () => {
    const result = resolveRelation(["gone", "live", "trashed"], pagesById);
    expect(result.pages).toEqual([live]);
    expect(result.missingIds).toEqual(["gone", "trashed"]);
  });

  it("never reads a page off the object prototype", () => {
    const result = resolveRelation(["__proto__", "constructor", "toString"], pagesById);
    expect(result.pages).toEqual([]);
    expect(result.missingIds).toEqual(["__proto__", "constructor", "toString"]);
  });
});

describe("cleanRelationIds", () => {
  const exists = (id: string) => id !== "gone";

  it("keeps existing pages once each, in order, without the row's own page", () => {
    expect(cleanRelationIds(["b", "row", "a", "b", "gone"], "row", exists)).toEqual(["b", "a"]);
  });

  it("returns an empty list when nothing is left", () => {
    expect(cleanRelationIds(["row", "gone"], "row", exists)).toEqual([]);
  });
});

describe("pruneRelationValues", () => {
  it("removes the pages from every relation, and empties a relation that has none left", () => {
    const properties = {
      p1: relation("p1", "row-1", ["a", "b"]),
      p2: relation("p2", "row-2", ["a"]),
      p3: relation("p3", "row-3", ["c"]),
    };
    pruneRelationValues(properties, new Set(["a"]));
    expect(properties.p1.value).toEqual(["b"]);
    expect(properties.p2.value).toBeNull();
    expect(properties.p3.value).toEqual(["c"]);
  });

  it("leaves other property types alone, even when their text looks like an id", () => {
    const text: PageProperty = {
      id: "t",
      pageId: "row",
      key: "Note",
      type: "text",
      value: "a",
    };
    const properties = { t: text };
    pruneRelationValues(properties, new Set(["a"]));
    expect(properties.t).toBe(text);
  });
});

describe("withRelationTitles", () => {
  const alpha = makePage({ id: "alpha", title: "Alpha" });
  const beta = makePage({ id: "beta", title: "Beta" });
  const pagesById = { alpha, beta };

  it("turns a relation into the title of its first available page", () => {
    const [result] = withRelationTitles(
      [relation("p1", "row", ["gone", "beta", "alpha"])],
      pagesById,
    );
    expect(result.value).toBe("Beta");
  });

  it("gives null when no page is available, and passes other properties through", () => {
    const text: PageProperty = {
      id: "t",
      pageId: "row",
      key: "Note",
      type: "text",
      value: "x",
    };
    const result = withRelationTitles([relation("p1", "row", ["gone"]), text], pagesById);
    expect(result[0].value).toBeNull();
    expect(result[1]).toBe(text);
  });

  it("returns the same list when there is no relation to change", () => {
    const list: PageProperty[] = [
      { id: "t", pageId: "row", key: "Note", type: "text", value: "x" },
    ];
    expect(withRelationTitles(list, pagesById)).toBe(list);
  });
});

describe("relationTargetIds", () => {
  it("lists the pages a column points at once each, in row order, for that column only", () => {
    const other = { ...relation("p3", "row-3", ["z"]), key: "Related" };
    const text: PageProperty = {
      id: "t",
      pageId: "row",
      key: "Project",
      type: "text",
      value: "q",
    };
    const list = [
      relation("p1", "row-1", ["b", "a"]),
      relation("p2", "row-2", ["a", "c"]),
      other,
      text,
    ];
    expect(relationTargetIds(list, "Project")).toEqual(["b", "a", "c"]);
  });
});
