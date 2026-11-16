import { describe, expect, it } from "vitest";

import {
  formatPropertyValue,
  getMultiSelectOptions,
  getSelectOptions,
  hasChoices,
  isEmptyPropertyValue,
  normalizeMultiValue,
  parseOptionList,
  SELECT_PRESET_OPTIONS,
  toggleMultiValue,
} from "@/lib/properties";

describe("parseOptionList", () => {
  it("splits on commas and trims each option", () => {
    expect(parseOptionList("Low, Medium ,High")).toEqual(["Low", "Medium", "High"]);
  });

  it("also splits on the Arabic comma", () => {
    expect(parseOptionList("منخفضة، متوسطة ،عالية, Other")).toEqual([
      "منخفضة",
      "متوسطة",
      "عالية",
      "Other",
    ]);
  });

  it("drops empty entries", () => {
    expect(parseOptionList(",, A ,, ,B,")).toEqual(["A", "B"]);
    expect(parseOptionList("   ")).toEqual([]);
  });

  it("removes duplicates case-insensitively, keeping the first spelling", () => {
    expect(parseOptionList("Bug, bug, BUG, Feature")).toEqual(["Bug", "Feature"]);
  });

  it("collapses inner whitespace", () => {
    expect(parseOptionList("In    review")).toEqual(["In review"]);
  });

  it("truncates an over-long option and caps the number of options", () => {
    expect(parseOptionList("x".repeat(100))[0]).toHaveLength(40);
    const many = Array.from({ length: 50 }, (_, i) => `opt${i}`).join(",");
    expect(parseOptionList(many)).toHaveLength(20);
  });
});

describe("getSelectOptions", () => {
  it("falls back to the shared preset when a property has no options of its own", () => {
    expect(getSelectOptions({ value: null })).toEqual(SELECT_PRESET_OPTIONS);
    expect(getSelectOptions({ options: [], value: null })).toEqual(SELECT_PRESET_OPTIONS);
  });

  it("uses the property's own options when it has them", () => {
    expect(getSelectOptions({ options: ["Low", "High"], value: "Low" })).toEqual([
      "Low",
      "High",
    ]);
  });

  it("keeps a current value that is no longer in the options", () => {
    expect(getSelectOptions({ options: ["Low", "High"], value: "Urgent" })).toEqual([
      "Low",
      "High",
      "Urgent",
    ]);
  });
});

describe("hasChoices", () => {
  it("is true for the two types that have a list of choices", () => {
    expect(hasChoices("select")).toBe(true);
    expect(hasChoices("multiSelect")).toBe(true);
    expect(hasChoices("url")).toBe(false);
    expect(hasChoices("text")).toBe(false);
  });
});

describe("getMultiSelectOptions", () => {
  it("uses the property's own choices, or the shared preset when it has none", () => {
    expect(getMultiSelectOptions({ options: ["A", "B"] })).toEqual(["A", "B"]);
    expect(getMultiSelectOptions({ options: [] })).toBe(SELECT_PRESET_OPTIONS);
    expect(getMultiSelectOptions({})).toBe(SELECT_PRESET_OPTIONS);
  });
});

describe("normalizeMultiValue", () => {
  const options = ["Red", "Green", "Blue"];

  it("keeps only current choices, once each, in the options' order", () => {
    expect(normalizeMultiValue(["Blue", "Red", "Blue"], options)).toEqual(["Red", "Blue"]);
  });

  it("drops a choice that was removed from the options", () => {
    expect(normalizeMultiValue(["Red", "Purple"], options)).toEqual(["Red"]);
  });

  it("treats anything that is not a list as no choice", () => {
    expect(normalizeMultiValue(null, options)).toEqual([]);
    expect(normalizeMultiValue("Red", options)).toEqual([]);
    expect(normalizeMultiValue(3, options)).toEqual([]);
    expect(normalizeMultiValue(true, options)).toEqual([]);
  });

  it("works with Arabic choices", () => {
    expect(normalizeMultiValue(["ب", "أ"], ["أ", "ب", "ج"])).toEqual(["أ", "ب"]);
  });
});

describe("toggleMultiValue", () => {
  const options = ["Red", "Green", "Blue"];

  it("switches a choice on, keeping the options' order", () => {
    expect(toggleMultiValue(["Blue"], "Red", options)).toEqual(["Red", "Blue"]);
    expect(toggleMultiValue(null, "Green", options)).toEqual(["Green"]);
  });

  it("switches a choice off", () => {
    expect(toggleMultiValue(["Red", "Blue"], "Red", options)).toEqual(["Blue"]);
  });

  it("gives null, not an empty list, when the last choice goes", () => {
    expect(toggleMultiValue(["Red"], "Red", options)).toBeNull();
  });

  it("clears a choice that was removed from the options while saving", () => {
    expect(toggleMultiValue(["Red", "Purple"], "Green", options)).toEqual(["Red", "Green"]);
  });
});

describe("isEmptyPropertyValue", () => {
  it("counts null, undefined, an empty string and an empty list as empty", () => {
    expect(isEmptyPropertyValue(null)).toBe(true);
    expect(isEmptyPropertyValue(undefined)).toBe(true);
    expect(isEmptyPropertyValue("")).toBe(true);
    expect(isEmptyPropertyValue([])).toBe(true);
  });

  it("counts zero, false and a filled list as a value", () => {
    expect(isEmptyPropertyValue(0)).toBe(false);
    expect(isEmptyPropertyValue(false)).toBe(false);
    expect(isEmptyPropertyValue(["a"])).toBe(false);
    expect(isEmptyPropertyValue("x")).toBe(false);
  });
});

describe("formatPropertyValue", () => {
  it("lists a multi-select's current choices", () => {
    expect(
      formatPropertyValue({
        type: "multiSelect",
        value: ["B", "A", "Gone"],
        options: ["A", "B"],
      }),
    ).toBe("A, B");
  });

  it("gives null for an empty multi-select", () => {
    expect(
      formatPropertyValue({ type: "multiSelect", value: null, options: ["A"] }),
    ).toBeNull();
    expect(
      formatPropertyValue({ type: "multiSelect", value: ["Gone"], options: ["A"] }),
    ).toBeNull();
  });

  it("lists the titles a relation's pages have, in order, and skips pages with no title to give", () => {
    const titles: Record<string, string> = { a: "Alpha", b: "Beta" };
    const titleOf = (id: string) => titles[id] ?? null;
    expect(formatPropertyValue({ type: "relation", value: ["b", "gone", "a"] }, titleOf)).toBe(
      "Beta, Alpha",
    );
    expect(formatPropertyValue({ type: "relation", value: ["gone"] }, titleOf)).toBeNull();
    expect(formatPropertyValue({ type: "relation", value: null }, titleOf)).toBeNull();
  });

  it("says nothing about a relation when it is not told the titles", () => {
    expect(formatPropertyValue({ type: "relation", value: ["a"] })).toBeNull();
  });

  it("shows only the host of a URL", () => {
    expect(formatPropertyValue({ type: "url", value: "https://www.example.com/a" })).toBe(
      "example.com",
    );
  });

  it("writes other values as text, and leaves out empty ones and booleans", () => {
    expect(formatPropertyValue({ type: "number", value: 0 })).toBe("0");
    expect(formatPropertyValue({ type: "text", value: "Hi" })).toBe("Hi");
    expect(formatPropertyValue({ type: "text", value: "" })).toBeNull();
    expect(formatPropertyValue({ type: "checkbox", value: false })).toBeNull();
  });
});
