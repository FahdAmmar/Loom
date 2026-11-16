import { describe, expect, it } from "vitest";

import {
  MAX_GALLERY_PROPERTIES,
  resolveGalleryProperties,
  toggleGalleryProperty,
} from "@/features/database/galleryUtils";
import type { DerivedColumn } from "@/features/database/tableUtils";

const columns: DerivedColumn[] = [
  { key: "Due", type: "date" },
  { key: "Owner", type: "text" },
  { key: "Points", type: "number" },
  { key: "Status", type: "select" },
];

describe("resolveGalleryProperties", () => {
  it("keeps the stored order", () => {
    expect(resolveGalleryProperties(["Status", "Due"], columns)).toEqual(["Status", "Due"]);
  });

  it("skips a name that is no longer a column", () => {
    expect(resolveGalleryProperties(["Gone", "Owner"], columns)).toEqual(["Owner"]);
  });

  it("lists a name once", () => {
    expect(resolveGalleryProperties(["Owner", "Owner"], columns)).toEqual(["Owner"]);
  });

  it("shows at most three, so a view copied from a board with more is not crowded", () => {
    const stored = ["Due", "Owner", "Points", "Status"];
    expect(resolveGalleryProperties(stored, columns)).toEqual(["Due", "Owner", "Points"]);
  });

  it("does not let a vanished name use up one of the three places", () => {
    expect(resolveGalleryProperties(["Gone", "Due", "Owner", "Points"], columns)).toEqual([
      "Due",
      "Owner",
      "Points",
    ]);
  });

  it("returns nothing for nothing", () => {
    expect(resolveGalleryProperties([], columns)).toEqual([]);
    expect(resolveGalleryProperties(["Due"], [])).toEqual([]);
  });
});

describe("toggleGalleryProperty", () => {
  it("switches a property on at the end", () => {
    expect(toggleGalleryProperty(["Due"], columns, "Owner", true)).toEqual(["Due", "Owner"]);
  });

  it("switches a property off", () => {
    expect(toggleGalleryProperty(["Due", "Owner"], columns, "Due", false)).toEqual(["Owner"]);
  });

  it("does not add a fourth property", () => {
    const three = ["Due", "Owner", "Points"];
    expect(three).toHaveLength(MAX_GALLERY_PROPERTIES);
    expect(toggleGalleryProperty(three, columns, "Status", true)).toBe(three);
  });

  it("still switches one off when three are shown", () => {
    expect(toggleGalleryProperty(["Due", "Owner", "Points"], columns, "Owner", false)).toEqual([
      "Due",
      "Points",
    ]);
  });

  it("does not add a property twice", () => {
    expect(toggleGalleryProperty(["Due"], columns, "Due", true)).toEqual(["Due"]);
  });

  it("counts only the properties that can still be shown", () => {
    expect(toggleGalleryProperty(["Gone", "Due", "Owner"], columns, "Points", true)).toEqual([
      "Gone",
      "Due",
      "Owner",
      "Points",
    ]);
  });

  it("keeps a name whose column is gone when another one is switched off", () => {
    expect(toggleGalleryProperty(["Gone", "Due"], columns, "Due", false)).toEqual(["Gone"]);
  });
});
