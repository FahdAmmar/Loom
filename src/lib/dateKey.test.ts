import { describe, expect, it } from "vitest";

import { isValidDateKey } from "@/lib/dateKey";

describe("isValidDateKey", () => {
  it("accepts real calendar dates, including a leap day", () => {
    expect(isValidDateKey("2026-10-21")).toBe(true);
    expect(isValidDateKey("2028-02-29")).toBe(true);
    expect(isValidDateKey("2026-12-31")).toBe(true);
  });

  it("rejects dates that do not exist", () => {
    expect(isValidDateKey("2026-02-29")).toBe(false);
    expect(isValidDateKey("2026-04-31")).toBe(false);
    expect(isValidDateKey("2026-13-01")).toBe(false);
    expect(isValidDateKey("2026-00-10")).toBe(false);
    expect(isValidDateKey("2026-10-00")).toBe(false);
  });

  it("rejects anything that is not strictly YYYY-MM-DD", () => {
    expect(isValidDateKey("2026-1-5")).toBe(false);
    expect(isValidDateKey("2026-10-21T00:00:00Z")).toBe(false);
    expect(isValidDateKey(" 2026-10-21")).toBe(false);
    expect(isValidDateKey("")).toBe(false);
    expect(isValidDateKey(20261021)).toBe(false);
    expect(isValidDateKey(null)).toBe(false);
    expect(isValidDateKey(undefined)).toBe(false);
  });
});
