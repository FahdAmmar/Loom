import { describe, expect, it } from "vitest";

import { APP_NAME, formatDocumentTitle } from "@/lib/documentTitle";

describe("formatDocumentTitle", () => {
  it("puts the screen name before the product name", () => {
    expect(formatDocumentTitle("Tasks")).toBe("Tasks — Loom");
  });

  it("keeps Arabic and mixed-script titles intact", () => {
    expect(formatDocumentTitle("المهام")).toBe("المهام — Loom");
    expect(formatDocumentTitle("خطة Q4")).toBe("خطة Q4 — Loom");
  });

  it("trims the screen name", () => {
    expect(formatDocumentTitle("  Graph \n")).toBe("Graph — Loom");
  });

  it("falls back to the product name when there is nothing to show", () => {
    expect(formatDocumentTitle(null)).toBe(APP_NAME);
    expect(formatDocumentTitle(undefined)).toBe(APP_NAME);
    expect(formatDocumentTitle("")).toBe(APP_NAME);
    expect(formatDocumentTitle("   ")).toBe(APP_NAME);
  });
});
