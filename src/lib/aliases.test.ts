import { describe, expect, it } from "vitest";

import {
  AliasError,
  aliasMatchedBy,
  matchesTitleOrAlias,
  MAX_ALIAS_LENGTH,
  MAX_ALIASES,
  normalizeAliases,
} from "@/lib/aliases";

function errorCodeOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof AliasError ? error.code : "not-an-alias-error";
  }
  return undefined;
}

describe("normalizeAliases", () => {
  it("trims each alias and collapses inner spaces", () => {
    expect(normalizeAliases(["  JS ", "type   script"], "JavaScript")).toEqual([
      "JS",
      "type script",
    ]);
  });

  it("returns an empty list for no aliases", () => {
    expect(normalizeAliases([], "JavaScript")).toEqual([]);
  });

  it("rejects an empty alias, including one that is only marks", () => {
    expect(errorCodeOf(() => normalizeAliases(["   "], "Page"))).toBe("empty");
    expect(errorCodeOf(() => normalizeAliases(["ـــ"], "Page"))).toBe("empty");
  });

  it("accepts 80 characters and rejects 81", () => {
    expect(normalizeAliases(["a".repeat(MAX_ALIAS_LENGTH)], "Page")).toHaveLength(1);
    expect(
      errorCodeOf(() => normalizeAliases(["a".repeat(MAX_ALIAS_LENGTH + 1)], "Page")),
    ).toBe("too-long");
  });

  it("rejects the page's own title, ignoring case and accents", () => {
    expect(errorCodeOf(() => normalizeAliases(["café"], "Cafe"))).toBe("duplicate");
    expect(errorCodeOf(() => normalizeAliases(["JAVASCRIPT"], "JavaScript"))).toBe("duplicate");
  });

  it("rejects an alias repeated in the same list", () => {
    expect(errorCodeOf(() => normalizeAliases(["JS", "js"], "JavaScript"))).toBe("duplicate");
  });

  it("treats Arabic spelling variants as the same alias", () => {
    expect(errorCodeOf(() => normalizeAliases(["مَدرَسة", "مدرسه"], "Page"))).toBe("duplicate");
  });

  it("allows exactly the maximum number and rejects one more", () => {
    const ten = Array.from({ length: MAX_ALIASES }, (_, i) => `alias ${i}`);
    expect(normalizeAliases(ten, "Page")).toHaveLength(MAX_ALIASES);
    expect(errorCodeOf(() => normalizeAliases([...ten, "one more"], "Page"))).toBe("limit");
  });
});

describe("matchesTitleOrAlias", () => {
  const page = { title: "JavaScript", aliases: ["JS", "ECMAScript"] };

  it("matches the title and any alias, as a substring", () => {
    expect(matchesTitleOrAlias(page, "java")).toBe(true);
    expect(matchesTitleOrAlias(page, "js")).toBe(true);
    expect(matchesTitleOrAlias(page, "ecma")).toBe(true);
  });

  it("does not match unrelated text", () => {
    expect(matchesTitleOrAlias(page, "python")).toBe(false);
  });

  it("works for a page that has no aliases", () => {
    expect(matchesTitleOrAlias({ title: "Notes" }, "not")).toBe(true);
    expect(matchesTitleOrAlias({ title: "Notes" }, "js")).toBe(false);
  });
});

describe("aliasMatchedBy", () => {
  const page = { title: "JavaScript", aliases: ["JS", "ECMAScript"] };

  it("returns the alias when only an alias matches", () => {
    expect(aliasMatchedBy(page, "ecma")).toBe("ECMAScript");
  });

  it("returns nothing when the title matches too", () => {
    // "script" is inside the title and inside "ECMAScript": the title is explanation enough.
    expect(aliasMatchedBy(page, "script")).toBeUndefined();
  });

  it("returns nothing for an empty query or no aliases", () => {
    expect(aliasMatchedBy(page, "  ")).toBeUndefined();
    expect(aliasMatchedBy({ title: "Notes" }, "xyz")).toBeUndefined();
  });
});
