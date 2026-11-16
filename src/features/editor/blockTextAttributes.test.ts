import { describe, expect, it } from "vitest";

import { blockTextAttributes, headingLevelOf } from "@/features/editor/blockTextAttributes";

describe("headingLevelOf", () => {
  it("maps the three heading block types to their level", () => {
    expect(headingLevelOf("heading1")).toBe(1);
    expect(headingLevelOf("heading2")).toBe(2);
    expect(headingLevelOf("heading3")).toBe(3);
  });

  it("gives every other block type, and no type, no level", () => {
    expect(headingLevelOf("paragraph")).toBeUndefined();
    expect(headingLevelOf("quote")).toBeUndefined();
    expect(headingLevelOf(undefined)).toBeUndefined();
  });
});

describe("blockTextAttributes", () => {
  const base = { emptyLabel: "Type something", contentLabel: "Block content" };

  it("always lets the browser pick the text direction per block", () => {
    const attributes = blockTextAttributes({
      ...base,
      isEmpty: false,
      headingLevel: undefined,
    });
    expect(attributes).toMatchObject({ class: "outline-none", dir: "auto" });
  });

  it("names an empty block by its placeholder", () => {
    const attributes = blockTextAttributes({ ...base, isEmpty: true, headingLevel: undefined });
    expect(attributes["aria-label"]).toBe("Type something");
  });

  it("keeps a name on a text box that has text, because its content never names it", () => {
    const attributes = blockTextAttributes({
      ...base,
      isEmpty: false,
      headingLevel: undefined,
    });
    expect(attributes["aria-label"]).toBe("Block content");
  });

  it("names a heading only while it is empty, so its own text is what gets announced", () => {
    const empty = blockTextAttributes({ ...base, isEmpty: true, headingLevel: 1 });
    const filled = blockTextAttributes({ ...base, isEmpty: false, headingLevel: 1 });

    expect(empty["aria-label"]).toBe("Type something");
    expect(filled).not.toHaveProperty("aria-label");
  });

  it("adds the heading role and level, and only for headings", () => {
    const heading = blockTextAttributes({ ...base, isEmpty: false, headingLevel: 2 });
    const plain = blockTextAttributes({ ...base, isEmpty: false, headingLevel: undefined });

    expect(heading).toMatchObject({ role: "heading", "aria-level": "2" });
    expect(plain).not.toHaveProperty("role");
    expect(plain).not.toHaveProperty("aria-level");
  });
});
