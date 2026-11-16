import { describe, expect, it } from "vitest";

import { normalizeForSearch, normalizeWithMap, toOriginalRange } from "@/lib/normalizeText";

describe("normalizeForSearch — rules", () => {
  it("lower-cases", () => {
    expect(normalizeForSearch("Weekly PLANNER")).toBe("weekly planner");
  });

  it("removes Arabic diacritics, superscript alef and tatweel", () => {
    expect(normalizeForSearch("مَدرَسةٌ")).toBe("مدرسه");
    expect(normalizeForSearch("الرَّحْمٰن")).toBe("الرحمن");
    expect(normalizeForSearch("كـــتاب")).toBe("كتاب");
  });

  it("removes Quranic annotation marks", () => {
    expect(normalizeForSearch("بِسْمِ ٱللَّهِ ۚ")).toBe("بسم الله ");
  });

  it.each([
    ["أ", "ا"],
    ["إ", "ا"],
    ["آ", "ا"],
    ["ٱ", "ا"],
  ])("folds the alef form %s to a bare alef", (input, expected) => {
    expect(normalizeForSearch(input)).toBe(expected);
  });

  it("folds alef maksura to yeh", () => {
    expect(normalizeForSearch("موسى")).toBe("موسي");
  });

  // Lossy on purpose: a user typing the colloquial spelling must still find the word.
  it("folds ta marbuta to heh, which makes the two spellings one word", () => {
    expect(normalizeForSearch("مدرسة")).toBe("مدرسه");
    expect(normalizeForSearch("مدرسه")).toBe("مدرسه");
  });

  it("maps Arabic-Indic and Persian digits to Western digits", () => {
    expect(normalizeForSearch("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(normalizeForSearch("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(normalizeForSearch("عام ٢٠٢٦")).toBe("عام 2026");
  });

  it("strips Latin accents", () => {
    expect(normalizeForSearch("Café Résumé")).toBe("cafe resume");
    expect(normalizeForSearch("Ångström")).toBe("angstrom");
    expect(normalizeForSearch("Việt Nam")).toBe("viet nam");
  });

  it("strips a decomposed accent as well as a precomposed one", () => {
    expect(normalizeForSearch("é")).toBe("e");
    expect(normalizeForSearch("é")).toBe("e");
  });

  it("turns a dotted capital I into a plain i instead of leaving a stray mark", () => {
    expect(normalizeForSearch("İstanbul")).toBe("istanbul");
  });

  it("leaves hamza on waw and yeh alone in v1", () => {
    expect(normalizeForSearch("مؤمن")).toBe("مؤمن");
    expect(normalizeForSearch("رئيس")).toBe("رئيس");
  });

  it("does not turn one kana or Hangul syllable into another letter", () => {
    expect(normalizeForSearch("が")).toBe("が");
    expect(normalizeForSearch("한글")).toBe("한글");
    expect(normalizeForSearch("が").includes(normalizeForSearch("か"))).toBe(false);
  });

  it("keeps punctuation, spaces, digits and other scripts intact", () => {
    expect(normalizeForSearch("Привет, мир! 42 — 你好")).toBe("привет, мир! 42 — 你好");
  });
});

describe("normalizeForSearch — edge cases", () => {
  it("returns an empty string for an empty string", () => {
    expect(normalizeForSearch("")).toBe("");
    expect(normalizeWithMap("")).toEqual({ text: "", map: [] });
  });

  it("returns an empty string when only ignorable marks are given", () => {
    expect(normalizeForSearch("ـَّـ")).toBe("");
  });

  it("keeps emoji, including ones outside the BMP", () => {
    expect(normalizeForSearch("Plan 🗺️ ✅")).toBe("plan 🗺️ ✅");
    expect(normalizeForSearch("👨‍👩‍👧")).toBe("👨‍👩‍👧");
  });

  it("does not throw on a lone surrogate", () => {
    expect(() => normalizeForSearch("a\ud83dz")).not.toThrow();
  });

  it.each([
    "Weekly PLANNER",
    "مَدرَسةٌ جميلة ٢٠٢٦",
    "أحمد وإبراهيم وآدم",
    "Café İstanbul",
    "Plan 🗺️",
    "موسى ـــ",
  ])("is idempotent for %j", (input) => {
    const once = normalizeForSearch(input);
    expect(normalizeForSearch(once)).toBe(once);
  });

  it("gives the same string with and without the map", () => {
    const sample = "ذهبَ الطالبُ إلى المَدرَسةِ صباحًا — Café İstanbul ٢٠٢٦";
    expect(normalizeWithMap(sample).text).toBe(normalizeForSearch(sample));
  });
});

describe("normalizeWithMap — the map", () => {
  const samples = [
    "plain ascii text",
    "مَدرَسةٌ جميلة",
    "ذهبَ الطالبُ إلى المَدرَسةِ صباحًا ٢٠٢٦",
    "Café Résumé",
    "İstanbul",
    "كـــتاب",
  ];

  it.each(samples)(
    "maps every output character back to the one that produced it: %j",
    (input) => {
      const { text, map } = normalizeWithMap(input);

      expect(map).toHaveLength(text.length);
      for (let i = 0; i < text.length; i++) {
        // The character at the mapped position, folded on its own, must contain this output.
        expect(normalizeForSearch(input[map[i]])).toContain(text[i]);
      }
      // Indexes only ever move forward.
      for (let i = 1; i < map.length; i++) expect(map[i]).toBeGreaterThanOrEqual(map[i - 1]);
    },
  );

  it("is the identity for plain ASCII", () => {
    expect(normalizeWithMap("abc").map).toEqual([0, 1, 2]);
  });

  it("skips the original positions of dropped characters", () => {
    // م + fatha + د + ra + sukun: the marks at 1 and 3 are dropped.
    const { text, map } = normalizeWithMap("مَدرْ");
    expect(text).toBe("مدر");
    expect(map).toEqual([0, 2, 3]);
  });

  it("maps a dotted capital I, which lower-cases to two characters, to a single i", () => {
    const { text, map } = normalizeWithMap("İx");
    expect(text).toBe("ix");
    expect(map).toEqual([0, 1]);
  });

  it("keeps both halves of an astral character on consecutive original positions", () => {
    const { text, map } = normalizeWithMap("a🗺b");
    expect(text).toBe("a🗺b");
    expect(map).toEqual([0, 1, 2, 3]);
  });
});

describe("toOriginalRange", () => {
  it("returns the same range when nothing was dropped", () => {
    const { map } = normalizeWithMap("weekly planner");
    expect(toOriginalRange(map, 14, 7, 14)).toEqual([7, 14]);
  });

  it("includes the diacritics that follow the last matched letter", () => {
    const original = "مَدرَسةٌ جميلة";
    const { text, map } = normalizeWithMap(original);
    const start = text.indexOf("مدرسه");
    const [from, to] = toOriginalRange(map, original.length, start, start + "مدرسه".length);

    expect(original.slice(from, to)).toBe("مَدرَسةٌ");
  });

  it("does not start the range on a diacritic that precedes the match", () => {
    const original = "ـَ مدرسة";
    const { text, map } = normalizeWithMap(original);
    const start = text.indexOf("مدرسه");
    const [from, to] = toOriginalRange(map, original.length, start, start + 5);

    expect(original.slice(from, to)).toBe("مدرسة");
  });

  it("ends at the original length when the match reaches the end", () => {
    const original = "جميلةٌ";
    const { text, map } = normalizeWithMap(original);
    expect(toOriginalRange(map, original.length, 0, text.length)).toEqual([0, original.length]);
  });

  // No rule produces this today (every fold yields one character or none); the guard keeps
  // the range correct if a future rule, such as a ligature split, does.
  it("does not cut a character in half when one original character produced several", () => {
    const map = [0, 0, 1]; // original "ab" folded to "xyb", where "a" became "xy"
    expect(toOriginalRange(map, 2, 0, 1)).toEqual([0, 1]);
  });

  it("falls back to the original length for a start past the end", () => {
    expect(toOriginalRange([0, 1], 5, 9, 9)).toEqual([5, 5]);
  });
});

describe("caseSensitive option", () => {
  it("keeps upper and lower case apart in plain and non-ASCII text", () => {
    expect(normalizeForSearch("Hello", { caseSensitive: true })).toBe("Hello");
    expect(normalizeForSearch("Ünï", { caseSensitive: true })).toBe("Uni");
  });

  it("still folds Arabic forms and diacritics", () => {
    expect(normalizeForSearch("مَدرَسة", { caseSensitive: true })).toBe("مدرسه");
  });

  it("keeps the original-index map valid", () => {
    const { text, map } = normalizeWithMap("Éa", { caseSensitive: true });
    expect(text).toBe("Ea");
    expect(map).toEqual([0, 1]);
  });

  it("lower-cases by default", () => {
    expect(normalizeForSearch("Hello")).toBe("hello");
    expect(normalizeForSearch("Ünï")).toBe("uni");
  });
});
