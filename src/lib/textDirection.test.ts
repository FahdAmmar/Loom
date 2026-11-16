import { describe, expect, it } from "vitest";

import { detectTextDirection } from "@/lib/textDirection";

describe("detectTextDirection", () => {
  it("reads English as left to right", () => {
    expect(detectTextDirection("Reading list")).toBe("ltr");
  });

  it("reads Arabic and Hebrew as right to left", () => {
    expect(detectTextDirection("قائمة القراءة")).toBe("rtl");
    expect(detectTextDirection("רשימה")).toBe("rtl");
  });

  it("looks past leading digits, punctuation and spaces", () => {
    expect(detectTextDirection("  1. (٢) مرحبا")).toBe("rtl");
    expect(detectTextDirection("— 2026: Plan")).toBe("ltr");
  });

  it("uses the first letter when scripts are mixed", () => {
    expect(detectTextDirection("مرحبا world")).toBe("rtl");
    expect(detectTextDirection("hello مرحبا")).toBe("ltr");
  });

  it("returns undefined when there is no letter yet", () => {
    expect(detectTextDirection("")).toBeUndefined();
    expect(detectTextDirection("123 -- ")).toBeUndefined();
  });
});
